import fs from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import schema from "@/schema/model.schema.json";
import type { ModelEntry } from "./types";
import { addressUrl, CHAINS, chainOf, type Chain } from "./chains";
import { validateContest } from "./danku";
import { prepareCall, UINT256_MAX } from "./callInput";
import { decodeReplay, isChatTarget, prepareChatPrompt, prepareTokenRead } from "./chatInput";

const ajv = new Ajv2020({ allErrors: true });
ajv.addFormat("date", (value: string) => {
  // Reject normalized dates such as February 30 as well as non-ISO input.
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
});
const matchesSchema = ajv.compile(schema);

// The fixed facts vocabulary. The facts answer a first-time reader's questions
// in one fixed order, so every entry reads the same way. TRAINING is the only
// optional row. A value starts with plain words, and the precise technical
// term follows in parentheses. ADDRESS and YEAR are never facts, because the
// site shows those rows from the top-level fields.
export const REQUIRED_FACT_LABELS = ["TYPE", "SIZE", "STORAGE", "OUTPUT"] as const;
export const OPTIONAL_FACT_LABELS = ["TRAINING"] as const;
export const FACT_ORDER = [
  "TYPE",
  "SIZE",
  "STORAGE",
  "TRAINING",
  "OUTPUT",
] as const;
// Every STORAGE value must name where the weights come from. "derived at
// read time" covers weights that the model calculates and does not store.
export const STORAGE_LOCATIONS = [
  "contract storage",
  "data contracts",
  "bytecode",
  "derived at read time",
] as const;
const FACT_LABELS = new Set<string>([
  ...REQUIRED_FACT_LABELS,
  ...OPTIONAL_FACT_LABELS,
]);

// The fixed links vocabulary. As with facts, every entry offers the same
// links in the same order. CONTRACT is required and always points at the
// entry's address in its chain's explorer (lib/chains.ts): evm.now for
// Ethereum, BscScan for BNB Smart Chain. Entries on one chain open in the
// same explorer.
export const LINK_ORDER = ["SITE", "ABOUT", "CONTRACT"] as const;
export function contractLinkUrl(address: string, chain: Chain = CHAINS.ethereum): string {
  return addressUrl(chain, address);
}

function semanticProblems(entry: ModelEntry, today: string): string[] {
  const problems: string[] = [];

  if (entry.releaseDate < "2015-01-01" || entry.releaseDate > "2100-12-31") {
    problems.push("releaseDate must be between 2015 and 2100");
  } else if (entry.releaseDate > today) {
    problems.push(`releaseDate ${entry.releaseDate} is in the future`);
  }

  const factLabels = new Set<string>();
  let lastOrderIndex = -1;
  let outOfOrder = false;
  for (const [label, value] of entry.facts) {
    const normalized = label.trim().toUpperCase();
    if (!FACT_LABELS.has(normalized)) {
      problems.push(
        `unknown fact label "${label}"; valid labels are: ${[...FACT_LABELS].join(", ")}`,
      );
      continue;
    }
    if (factLabels.has(normalized)) {
      problems.push(`fact label "${label}" is duplicated`);
    }
    factLabels.add(normalized);

    const orderIndex = FACT_ORDER.indexOf(normalized as (typeof FACT_ORDER)[number]);
    if (orderIndex < lastOrderIndex && !outOfOrder) {
      outOfOrder = true;
      problems.push(`facts must follow the order ${FACT_ORDER.join(", ")}`);
    }
    lastOrderIndex = Math.max(lastOrderIndex, orderIndex);

    if (normalized === "SIZE" && !/\d/.test(value)) {
      problems.push(`SIZE value "${value}" must contain a number`);
    }
    if (
      normalized === "STORAGE" &&
      !STORAGE_LOCATIONS.some((location) => value.toLowerCase().includes(location))
    ) {
      problems.push(
        `STORAGE value "${value}" must name where the weights live: ${STORAGE_LOCATIONS.join(", ")}`,
      );
    }
  }
  for (const required of REQUIRED_FACT_LABELS) {
    if (!factLabels.has(required)) {
      problems.push(`missing required fact label "${required}"`);
    }
  }

  if (entry.danku) problems.push(...validateContest(entry, entry.danku));

  const preview = entry.preview;
  const input = entry.call.input;
  if (isChatTarget(entry)) {
    // The example token's stored exchange is read live, so `npm run verify`
    // checks that it encodes to the registered calldata. Here the registered
    // call must be a canonical replay(bytes, bytes32) encoding, and both
    // mode examples must pass the same runtime validators visitors hit.
    const { token, chat } = entry.call.input;
    const replay = decodeReplay(entry.call.calldata);
    if (!replay) problems.push("a chat input requires calldata that encodes replay(bytes prompt, bytes32 seed)");
    else if (replay.prompt.length > chat.maxBytes) problems.push("the registered prompt is longer than chat.maxBytes");
    if (BigInt(token.max) > UINT256_MAX) problems.push("chat token max must fit in uint256");
    try {
      prepareTokenRead(entry, entry.call.input.example);
    } catch (error) {
      problems.push(`invalid token example: ${error instanceof Error ? error.message : String(error)}`);
    }
    try {
      prepareChatPrompt(entry, chat.example, `0x${"00".repeat(32)}`);
    } catch (error) {
      problems.push(`invalid chat example: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (preview?.kind !== "chat-answer") problems.push("a chat input requires a chat-answer preview");
  } else if (input) {
    if (input.kind === "uint" && BigInt(input.max) > UINT256_MAX) {
      problems.push("input max must fit in uint256");
    }
    try {
      if (prepareCall(entry, input.example).call.calldata.toLowerCase() !== entry.call.calldata.toLowerCase()) {
        problems.push("input example must encode to the registered calldata");
      }
    } catch (error) {
      problems.push(`invalid input example: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const urls = new Set<string>();
  const linkLabels = new Set<string>();
  let lastLinkIndex = -1;
  let linksOutOfOrder = false;
  for (const link of entry.links) {
    const label = link.label.trim().toUpperCase();
    const linkIndex = LINK_ORDER.indexOf(label as (typeof LINK_ORDER)[number]);
    if (linkIndex === -1) {
      problems.push(
        `unknown link label "${link.label}"; valid labels are: ${LINK_ORDER.join(", ")}`,
      );
      continue;
    }
    if (linkLabels.has(label)) {
      problems.push(`link label "${link.label}" is duplicated`);
    }
    linkLabels.add(label);
    if (linkIndex < lastLinkIndex && !linksOutOfOrder) {
      linksOutOfOrder = true;
      problems.push(`links must follow the order ${LINK_ORDER.join(", ")}`);
    }
    lastLinkIndex = Math.max(lastLinkIndex, linkIndex);

    if (
      label === "CONTRACT" &&
      link.url !== contractLinkUrl(entry.address, chainOf(entry))
    ) {
      problems.push(
        `CONTRACT link must be "${contractLinkUrl(entry.address, chainOf(entry))}" (got "${link.url}")`,
      );
    }

    try {
      const url = new URL(link.url);
      if (url.protocol !== "https:" || !url.hostname) {
        problems.push(`link "${link.label}" must use an absolute HTTPS URL`);
        continue;
      }
      if (urls.has(url.href)) {
        problems.push(`link URL "${link.url}" is duplicated`);
      }
      urls.add(url.href);
    } catch {
      problems.push(`link "${link.label}" is not a valid URL`);
    }
  }
  if (!linkLabels.has("CONTRACT")) {
    problems.push(`missing required link "CONTRACT"`);
  }

  return problems;
}

export function parseModelEntry(
  raw: unknown,
  file: string,
  today = new Date().toISOString().slice(0, 10),
): ModelEntry {
  if (!matchesSchema(raw)) {
    throw new Error(
      `models/${file} failed schema validation:\n` +
        ajv.errorsText(matchesSchema.errors, { separator: "\n" }),
    );
  }

  const entry = raw as unknown as ModelEntry;
  if (`${entry.slug}.json` !== file) {
    throw new Error(
      `models/${file}: slug "${entry.slug}" must match the file name`,
    );
  }

  const problems = semanticProblems(entry, today);
  if (problems.length > 0) {
    throw new Error(`models/${file} failed registry validation:\n${problems.join("\n")}`);
  }

  return entry;
}

// For build time only. Load and validate the registry before the page uses it.
export function loadModels(root = process.cwd()): ModelEntry[] {
  const dir = path.join(root, "models");
  const files = fs
    .readdirSync(dir)
    .filter((file) => file.endsWith(".json"))
    .sort();

  const entries = files.map((file) => {
    let raw: unknown;
    try {
      raw = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`models/${file} is not valid JSON: ${message}`);
    }
    return parseModelEntry(raw, file);
  });

  const slugs = new Set<string>();
  for (const entry of entries) {
    if (slugs.has(entry.slug)) {
      throw new Error(`duplicate slug: ${entry.slug}`);
    }
    slugs.add(entry.slug);
  }

  return entries.sort(
    (a, b) => a.releaseDate.localeCompare(b.releaseDate) || a.slug.localeCompare(b.slug),
  );
}

// The chains in the registry, in catalog order of first appearance, for the
// page header and the social image: "ETHEREUM MAINNET" while every entry is on
// Ethereum, then "ETHEREUM · BNB SMART CHAIN".
export function networkLabel(entries: Pick<ModelEntry, "chain">[]): string {
  const names = [...new Set(entries.map((entry) => chainOf(entry).name.toUpperCase()))];
  return names.length === 1 ? `${names[0]} MAINNET` : names.join(" · ");
}
