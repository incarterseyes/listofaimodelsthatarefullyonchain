import assert from "node:assert/strict";
import test from "node:test";
import { abiWord } from "@/lib/abiReturn";
import { inspectChatEvmPrompt, sanitizeChatEvm } from "@/lib/chatevmTokenizer";
import {
  decodeReplay,
  decodeTokenRead,
  encodeReplay,
  isChatTarget,
  prepareChatPrompt,
  prepareTokenRead,
  prepareTokenReplay,
  type ChatTarget,
} from "@/lib/chatInput";
import { loadModels, parseModelEntry } from "@/lib/models";
import { isValidReturnShape } from "@/lib/preview";

function chatevm(): ChatTarget {
  const entry = loadModels().find((entry) => entry.slug === "chatevm");
  assert.ok(entry && isChatTarget(entry));
  return structuredClone(entry) as ChatTarget;
}

// exchange(14) on the ChatEVM minter, as returned on mainnet.
const TOKEN_14 = `0x${[
  abiWord(96n),
  abiWord(160n),
  "4c6ea9c59151bb2fe32f904b688b489031dc51e097247e8319104bb2847ebee1",
  abiWord(23n),
  "746865206d6f64656c206973207468652063616e766173000000000000000000",
  abiWord(36n),
  "62726561642e2069742069732061726974686d6574696320796f752063616e20",
  "6561742e00000000000000000000000000000000000000000000000000000000",
].join("")}`;

test("replay calldata round-trips and the registered call decodes canonically", () => {
  const entry = chatevm();
  const replay = decodeReplay(entry.call.calldata);
  assert.ok(replay);
  assert.equal(new TextDecoder().decode(replay.prompt), "the model is the canvas");
  assert.equal(encodeReplay(replay.selector, replay.prompt, replay.seed), entry.call.calldata.toLowerCase());
  assert.equal(decodeReplay(`${entry.call.calldata}00`), null);
  assert.equal(decodeReplay(`${entry.call.calldata.slice(0, -2)}01`), null);
});

test("TOKEN mode reads the example token and replays it as the registered call", () => {
  const entry = chatevm();
  const read = prepareTokenRead(entry, " 14 ");
  assert.equal(read.address, entry.call.input.token.address);
  assert.equal(read.call.calldata, `0x53556559${abiWord(14n)}`);
  assert.equal(read.call.returnShape, "chat-exchange");
  assert.equal(isValidReturnShape("chat-exchange", TOKEN_14), true);

  const exchange = decodeTokenRead(TOKEN_14);
  assert.deepEqual(exchange, {
    read: "the model is the canvas",
    reply: "bread. it is arithmetic you can eat.",
    seed: "0x4c6ea9c59151bb2fe32f904b688b489031dc51e097247e8319104bb2847ebee1",
  });
  const replay = prepareTokenReplay(entry, exchange!);
  assert.equal(replay.address, entry.address);
  assert.equal(replay.call.calldata, entry.call.calldata.toLowerCase());
  assert.equal(replay.call.expectedReturnBytes, 288);
});

test("TOKEN mode rejects bad IDs and malformed stored exchanges", () => {
  const entry = chatevm();
  assert.throws(() => prepareTokenRead(entry, "10000"), /from 0 to 9999/);
  assert.throws(() => prepareTokenRead(entry, "0x0e"), /digits only/);
  assert.throws(() => prepareTokenRead(entry, "-1"), /digits only/);
  assert.equal(decodeTokenRead(`${TOKEN_14}${abiWord(0n)}`), null);
  assert.equal(decodeTokenRead(`0x${abiWord(128n)}${TOKEN_14.slice(66)}`), null);
  assert.equal(isValidReturnShape("chat-exchange", `${TOKEN_14}${abiWord(0n)}`), false);
});

test("ChatEVM tokenizer mirrors sanitize, BPE token counts, and contract revert limits", () => {
  assert.deepEqual(sanitizeChatEvm("  Hello,   WORLD!! "), {
    text: "hello, world!!",
    bytes: 19,
    replaced: false,
  });
  assert.deepEqual(sanitizeChatEvm("café (test)"), {
    text: "caf? ?test?",
    bytes: 12,
    replaced: true,
  });

  const example = inspectChatEvmPrompt("what do you dream about?");
  assert.equal(example.ok, true);
  assert.equal(example.tokens.join(""), "what do you dream about?");
  assert.ok(example.tokens.length <= 12);
  assert.equal(example.note, null);

  const nonAscii = inspectChatEvmPrompt("café");
  assert.equal(nonAscii.ok, true);
  assert.match(nonAscii.note ?? "", /plain ASCII/);

  const longWord = inspectChatEvmPrompt("a".repeat(25));
  assert.equal(longWord.ok, false);
  assert.equal(longWord.reason, "word");

  const tooManyTokens = inspectChatEvmPrompt("one two three four five six seven eight nine ten eleven twelve thirteen");
  assert.equal(tooManyTokens.ok, false);
  assert.equal(tooManyTokens.reason, "tokens");
  assert.ok(tooManyTokens.tokens.length > 12);

  const tooManyBytes = inspectChatEvmPrompt("a ".repeat(81));
  assert.equal(tooManyBytes.ok, false);
  assert.equal(tooManyBytes.reason, "bytes");
});

test("CHAT mode replays the visitor's words with the given seed and enforces tokenizer limits", () => {
  const entry = chatevm();
  const seed = `0x${"11".repeat(32)}`;
  const prepared = prepareChatPrompt(entry, "tell me a joke", seed);
  assert.equal(prepared.address, entry.address);
  assert.equal(prepared.call.returnShape, "chat-answer");
  const decoded = decodeReplay(prepared.call.calldata);
  assert.equal(new TextDecoder().decode(decoded!.prompt), "tell me a joke");
  assert.equal(decoded!.seed, seed);
  assert.equal(decoded!.selector, entry.call.calldata.slice(0, 10));

  assert.throws(() => prepareChatPrompt(entry, "   ", seed), /Type a message/);
  assert.throws(() => prepareChatPrompt(entry, "a".repeat(25), seed), /24 characters/);
  assert.throws(
    () => prepareChatPrompt(entry, "one two three four five six seven eight nine ten eleven twelve thirteen", seed),
    /window is 12/,
  );
  assert.throws(() => prepareChatPrompt(entry, "a ".repeat(81), seed), /limit is 160/);
  assert.throws(() => prepareChatPrompt(entry, "hi", "0x1234"), /32 bytes/);
});

test("CHAT mode keeps the exact size check when it repeats the registered call", () => {
  const entry = chatevm();
  const prepared = prepareChatPrompt(
    entry,
    "the model is the canvas",
    "0x4c6ea9c59151bb2fe32f904b688b489031dc51e097247e8319104bb2847ebee1",
  );
  assert.equal(prepared.call.expectedReturnBytes, 288);
});

test("registry validation rejects chat inputs that drift from their rules", () => {
  const base = chatevm();
  const variants: Array<[string, (entry: ChatTarget) => void, RegExp]> = [
    ["calldata", (entry) => { entry.call.calldata = `0xc87b56dd${abiWord(1n)}` as `0x${string}`; }, /replay\(bytes prompt, bytes32 seed\)/],
    ["example", (entry) => { entry.call.input.example = "10000"; }, /invalid token example/],
    ["blank chat example", (entry) => { entry.call.input.chat.example = "   "; }, /invalid chat example/],
    ["overlong chat example", (entry) => { entry.call.input.chat.example = "one two three four five six seven eight nine ten eleven twelve thirteen"; }, /invalid chat example/],
    ["token max overflow", (entry) => { entry.call.input.token.max = (1n << 256n).toString(); }, /fit in uint256/],
    ["preview", (entry) => { entry.preview = { kind: "words" }; }, /chat-answer preview/],
    ["manualReturn", (entry) => { entry.call.manualReturn = "text"; }, /matching preview kind/],
    ["too short expectedReturnBytes", (entry) => { entry.call.expectedReturnBytes = 160; }, /at least 192 bytes/],
  ];
  for (const [name, change, error] of variants) {
    const entry = structuredClone(base);
    change(entry);
    assert.throws(() => parseModelEntry(entry, "chatevm.json"), error, name);
  }
});

test("the chat input schema rejects unknown fields and a missing token source", () => {
  const base = chatevm();
  const extra = structuredClone(base) as unknown as { call: { input: { token: Record<string, unknown> } } };
  extra.call.input.token.extra = true;
  assert.throws(() => parseModelEntry(extra, "chatevm.json"), /schema/);
  const missing = structuredClone(base) as unknown as { call: { input: Record<string, unknown> } };
  delete missing.call.input.token;
  assert.throws(() => parseModelEntry(missing, "chatevm.json"), /schema/);
});
