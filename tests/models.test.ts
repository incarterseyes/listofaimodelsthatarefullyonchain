import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { loadModels, networkLabel, parseModelEntry } from "@/lib/models";
import { chainOf } from "@/lib/chains";

const valid = loadModels()[0];

function copyValid() {
  return structuredClone(valid);
}

test("the checked-in registry passes deterministic validation", () => {
  const entries = loadModels();
  assert.ok(entries.length > 0);
  assert.equal(new Set(entries.map(({ slug }) => slug)).size, entries.length);
});

function readModelTable() {
  const lines = fs.readFileSync("README.md", "utf8").split(/\r?\n/);
  const start = lines.indexOf("| Model | Author | Release date |");
  assert.ok(start >= 0, "Missing model table in README.md");
  const rows = [];
  for (const line of lines.slice(start + 2)) {
    if (!line.startsWith("|")) break;
    rows.push(line.split("|").slice(1, -1).map((cell) => cell.trim()));
  }
  return rows;
}

test("README.md lists every model and author in catalog order", () => {
  assert.deepEqual(
    readModelTable().map(([model, author]) => [model, author]),
    loadModels().map(({ slug, title, author }) => [
      `[${title}](https://listofaimodelsthatarefullyonchain.com/#${slug})`,
      author,
    ]),
  );
});

test("README.md links each model's release date to supporting evidence", () => {
  const rows = readModelTable();
  const models = loadModels();
  assert.equal(rows.length, models.length);
  for (const [index, entry] of models.entries()) {
    const { slug, releaseDate } = entry;
    const link = rows[index][2]?.match(/^\[([^\]]+)\]\((https:\/\/[^\s]+)\)$/);
    assert.ok(link, `Missing date evidence for ${slug}`);
    assert.equal(link[1], releaseDate, `Incorrect release date for ${slug}`);
    const source = new URL(link[2]);
    const explorer = new URL(chainOf(entry).explorer);
    if (source.pathname.startsWith("/tx/") || source.hostname === explorer.hostname) {
      assert.equal(source.origin, explorer.origin, `Use ${explorer.host} for ${slug}'s transaction link`);
      assert.match(source.pathname, /^\/tx\/0x[0-9a-fA-F]{64}$/, `Invalid transaction link for ${slug}`);
      assert.equal(link[2], `${explorer.origin}${source.pathname}`, `Invalid transaction link for ${slug}`);
    }
  }
});

test("releaseDate requires a complete, valid calendar date", () => {
  for (const releaseDate of [
    undefined, 20261201, "2026-12", "2026-2-01", "2025-02-29", "2026-04-31",
    "2026-00-01", "2026-12-00", "2026-12-01T00:00:00Z",
  ]) {
    assert.throws(
      () => parseModelEntry({ ...copyValid(), releaseDate }, `${valid.slug}.json`),
      /failed schema validation/,
    );
  }
});

test("release dates after today in UTC are rejected, even in the same month", () => {
  for (const releaseDate of ["2026-09-11", "2026-10-01", "2027-01-01"]) {
    assert.throws(
      () => parseModelEntry({ ...copyValid(), releaseDate }, `${valid.slug}.json`, "2026-09-10"),
      /is in the future/,
    );
  }
});

test("today and past dates, including leap days, are accepted", () => {
  for (const releaseDate of ["2026-09-10", "2026-09-09", "2024-02-29"]) {
    assert.doesNotThrow(
      () => parseModelEntry({ ...copyValid(), releaseDate }, `${valid.slug}.json`, "2026-09-10"),
    );
  }
});

test("registry sorts by full date and uses slug only for same-day ties", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "model-order-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, "models"));
  for (const [slug, releaseDate] of [
    ["a-new-model", "2025-08-10"],
    ["z-same-day", "2025-08-09"],
    ["z-previous-year", "2024-12-31"],
    ["z-earlier-month", "2025-01-01"],
    ["b-same-day", "2025-08-09"],
  ] as const) {
    fs.writeFileSync(
      path.join(root, "models", `${slug}.json`),
      JSON.stringify({ ...copyValid(), slug, releaseDate }),
    );
  }
  assert.deepEqual(loadModels(root).map(({ slug }) => slug), [
    "z-previous-year",
    "z-earlier-month",
    "b-same-day",
    "z-same-day",
    "a-new-model",
  ]);
});

test("odd-length calldata is rejected", () => {
  const entry = copyValid();
  entry.call.calldata = "0x0";
  assert.throws(
    () => parseModelEntry(entry, `${entry.slug}.json`),
    /failed schema validation/,
  );
});

test("unknown and duplicate fact labels are rejected", () => {
  const entry = copyValid();
  entry.facts = [
    ["TYPE", "a network"],
    ["CHAIN", "not a fact"],
    ["TRAINING", "one"],
    ["TRAINING", "two"],
  ];
  assert.throws(
    () => parseModelEntry(entry, `${entry.slug}.json`),
    /unknown fact label "CHAIN"; valid labels are:[\s\S]*"TRAINING" is duplicated/,
  );
});

test("the core fact labels are required", () => {
  const entry = copyValid();
  entry.facts = [["TRAINING", "trained offchain"], ["TRAINING", "x"], ["TRAINING", "y"], ["TRAINING", "z"]];
  assert.throws(
    () => parseModelEntry(entry, `${entry.slug}.json`),
    /missing required fact label "TYPE"[\s\S]*"SIZE"[\s\S]*"STORAGE"[\s\S]*"OUTPUT"/,
  );
});

test("facts must follow the fixed order", () => {
  const entry = copyValid();
  const [first, ...rest] = entry.facts;
  entry.facts = [...rest, first];
  assert.throws(
    () => parseModelEntry(entry, `${entry.slug}.json`),
    /facts must follow the order TYPE, SIZE, STORAGE, TRAINING, OUTPUT/,
  );
});

test("SIZE values must contain a number", () => {
  const entry = copyValid();
  entry.facts = entry.facts.map(([label, value]) =>
    label === "SIZE" ? [label, "many weights"] : [label, value],
  ) as [string, string][];
  assert.throws(
    () => parseModelEntry(entry, `${entry.slug}.json`),
    /SIZE value "many weights" must contain a number/,
  );
});

test("STORAGE values must name where the weights live", () => {
  const entry = copyValid();
  entry.facts = entry.facts.map(([label, value]) =>
    label === "STORAGE" ? [label, "on IPFS"] : [label, value],
  ) as [string, string][];
  assert.throws(
    () => parseModelEntry(entry, `${entry.slug}.json`),
    /STORAGE value "on IPFS" must name where the weights live: contract storage, data contracts, bytecode, derived at read time/,
  );
});

test("entries need no output size and older submissions still load", () => {
  const entry = copyValid();
  assert.ok(!("expectedReturnBytes" in entry.call));
  const legacy = { ...entry, call: { ...entry.call, expectedReturnBytes: 7424, manualReturn: "token-uri" } };
  assert.doesNotThrow(() => parseModelEntry(legacy, `${entry.slug}.json`));
});

test("unknown link labels and duplicate URLs are rejected", () => {
  const entry = copyValid();
  entry.links = [
    { label: "GITHUB", url: "https://example.com" },
    { label: "SITE", url: "https://example.com/a" },
    { label: "ABOUT", url: "https://example.com/a" },
  ];
  assert.throws(
    () => parseModelEntry(entry, `${entry.slug}.json`),
    /unknown link label "GITHUB"; valid labels are: SITE, ABOUT, CONTRACT[\s\S]*duplicated/,
  );
});

test("the CONTRACT link is required and pinned to evm.now with exact address casing", () => {
  const entry = copyValid();
  entry.links = [{ label: "SITE", url: "https://example.com" }];
  assert.throws(
    () => parseModelEntry(entry, `${entry.slug}.json`),
    /missing required link "CONTRACT"/,
  );

  entry.links = [
    { label: "CONTRACT", url: `https://etherscan.io/address/${entry.address}` },
  ];
  assert.throws(
    () => parseModelEntry(entry, `${entry.slug}.json`),
    /CONTRACT link must be "https:\/\/evm\.now\/address\//,
  );

  assert.notEqual(entry.address, entry.address.toLowerCase());
  entry.links = [
    { label: "CONTRACT", url: `https://evm.now/address/${entry.address.toLowerCase()}` },
  ];
  assert.throws(
    () => parseModelEntry(entry, `${entry.slug}.json`),
    /CONTRACT link must be "https:\/\/evm\.now\/address\//,
  );
});

test("links must follow the fixed order", () => {
  const entry = copyValid();
  entry.links = [
    { label: "CONTRACT", url: `https://evm.now/address/${entry.address}` },
    { label: "SITE", url: "https://example.com" },
  ];
  assert.throws(
    () => parseModelEntry(entry, `${entry.slug}.json`),
    /links must follow the order SITE, ABOUT, CONTRACT/,
  );
});

test("a BNB Smart Chain entry links its CONTRACT to BscScan", () => {
  const entry = copyValid();
  entry.chain = "bnb-smart-chain";
  assert.throws(
    () => parseModelEntry(entry, `${entry.slug}.json`),
    /CONTRACT link must be "https:\/\/bscscan\.com\/address\//,
  );
  entry.links = entry.links.map((link) =>
    link.label === "CONTRACT" ? { ...link, url: `https://bscscan.com/address/${entry.address}` } : link,
  );
  assert.equal(parseModelEntry(entry, `${entry.slug}.json`).chain, "bnb-smart-chain");
});

test("an unknown chain is rejected", () => {
  const entry = { ...copyValid(), chain: "solana" };
  assert.throws(() => parseModelEntry(entry, `${entry.slug}.json`), /failed schema validation/);
});

test("the network label names every chain in the registry", () => {
  assert.equal(networkLabel([{}, { chain: "ethereum" }]), "ETHEREUM MAINNET");
  assert.equal(networkLabel([{}, { chain: "bnb-smart-chain" }]), "ETHEREUM · BNB SMART CHAIN");
});
