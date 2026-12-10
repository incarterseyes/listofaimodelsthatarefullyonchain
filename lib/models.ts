import fs from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import schema from "@/schema/model.schema.json";
import type { ModelEntry } from "./types";
import { prepareCall, UINT256_MAX } from "./callInput";
import { decodeReplay, isChatTarget, prepareChatPrompt, prepareTokenRead } from "./chatInput";

const ajv = new Ajv2020({ allErrors: true });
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
// entry's address on evm.now, so every entry opens in the same explorer.
export const LINK_ORDER = ["SITE", "ABOUT", "CONTRACT"] as const;
export function contractLinkUrl(address: string): string {
  return `https://evm.now/address/${address}`;
}

function semanticProblems(
  entry: ModelEntry,
  currentYear: number,
  currentMonth: number,
): string[] {
  const problems: string[] = [];

  if (entry.year > currentYear) {
    problems.push(`year ${entry.year} is in the future`);
  } else if (entry.year === currentYear && entry.month > currentMonth) {
    problems.push(`month ${entry.month} of ${entry.year} is in the future`);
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
  if (entry.call.manualReturn && (!input || preview?.kind !== entry.call.manualReturn)) {
    problems.push("manualReturn requires an input and a matching preview kind");
  }
  if (preview) {
    const expected = entry.call.expectedReturnBytes;
    if (preview.kind === "grayscale-image") {
      const size = preview.width * preview.height;
      if (expected !== size && expected !== size + 64) {
        problems.push(
          `preview declares a ${preview.width}×${preview.height} image (${size} bytes, or ${size + 64} with ABI framing) but expectedReturnBytes is ${expected}`,
        );
      }
    } else if (preview.kind === "fields") {
      if (expected !== preview.fields.length * 32) {
        problems.push(
          `preview declares ${preview.fields.length} fields (${preview.fields.length * 32} bytes) but expectedReturnBytes is ${expected}`,
        );
      }
    } else if (preview.kind === "logits") {
      if (expected < 96 || (expected - 64) % 32 !== 0) {
        problems.push(
          `logits preview requires an ABI dynamic array (64 header bytes + one 32-byte word per logit) but expectedReturnBytes is ${expected}`,
        );
      }
    } else if (preview.kind === "chat-answer") {
      if (expected < 192 || expected % 32 !== 0) {
        problems.push(
          `chat-answer preview requires an ABI Answer tuple (at least 192 bytes, multiple of 32) but expectedReturnBytes is ${expected}`,
        );
      }
    } else if (expected % 32 !== 0) {
      // words, svg, token-uri, text, market-state, perceptron, and html-page
      // all decode ABI data in 32-byte words.
      problems.push(
        `${preview.kind} preview requires a multiple of 32 return bytes but expectedReturnBytes is ${expected}`,
      );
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
      link.url !== contractLinkUrl(entry.address)
    ) {
      problems.push(
        `CONTRACT link must be "${contractLinkUrl(entry.address)}" (got "${link.url}")`,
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
  currentYear = new Date().getUTCFullYear(),
  currentMonth = new Date().getUTCMonth() + 1,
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

  const problems = semanticProblems(entry, currentYear, currentMonth);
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
    (a, b) =>
      a.year - b.year ||
      a.month - b.month ||
      a.slug.localeCompare(b.slug),
  );
}
