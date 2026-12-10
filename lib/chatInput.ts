import {
  abiWord,
  bytesToHex,
  decodeChatAnswer,
  decodeChatExchange,
  hexToBytes,
  wordAt,
  type ChatExchange,
} from "./abiReturn";
import { parseUint } from "./callInput";
import { inspectChatEvmPrompt } from "./chatevmTokenizer";
import type { CallInput, CallTarget, PreparedCallTarget } from "./types";

// Calls for an IChatModel entry. The registered call is replay(prompt, seed)
// on the model. TOKEN mode first reads a token's stored exchange from the
// collection contract that the entry names, then replays it. CHAT mode replays
// the visitor's own words with a fresh random seed. Both keep the registered
// contract and the replay selector fixed.

export type ChatInput = Extract<CallInput, { kind: "chat" }>;
export type ChatTarget = CallTarget & { call: CallTarget["call"] & { input: ChatInput } };

export function isChatTarget(target: CallTarget): target is ChatTarget {
  return target.call.input?.kind === "chat";
}

// replay(bytes prompt, bytes32 seed): the selector, the prompt offset (64),
// the seed, then the prompt's length and its bytes padded to whole words.
export function encodeReplay(selector: string, prompt: Uint8Array, seed: string): `0x${string}` {
  if (!/^0x[0-9a-fA-F]{8}$/.test(selector)) throw new Error("The entry has an invalid replay selector.");
  if (!/^0x[0-9a-fA-F]{64}$/.test(seed)) throw new Error("A seed must be 32 bytes of hexadecimal.");
  const body = bytesToHex(prompt).padEnd(Math.ceil(prompt.length / 32) * 64, "0");
  return `${selector}${abiWord(64n)}${seed.slice(2)}${abiWord(BigInt(prompt.length))}${body}`.toLowerCase() as `0x${string}`;
}

// The inverse of encodeReplay, used to check a registered call. It accepts
// only the canonical encoding.
export function decodeReplay(calldata: string): { selector: string; prompt: Uint8Array; seed: `0x${string}` } | null {
  const bytes = hexToBytes(calldata);
  if (!bytes || bytes.length < 4 + 96) return null;
  const args = bytes.subarray(4);
  if (wordAt(args, 0) !== 64n) return null;
  const length = Number(wordAt(args, 64));
  if (!Number.isSafeInteger(length) || args.length !== 96 + Math.ceil(length / 32) * 32) return null;
  if (args.subarray(96 + length).some((byte) => byte !== 0)) return null;
  return {
    selector: calldata.slice(0, 10).toLowerCase(),
    prompt: args.slice(96, 96 + length),
    seed: `0x${bytesToHex(args.subarray(32, 64))}`,
  };
}

export function randomSeed(): `0x${string}` {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return `0x${bytesToHex(bytes)}`;
}

// A replay of the registered example keeps the exact size check. Any other
// replay is checked for the Answer format after the servers agree.
function replayTarget(target: ChatTarget, calldata: `0x${string}`): PreparedCallTarget {
  const { slug, address, preview, call } = target;
  return {
    slug,
    address,
    preview,
    call: calldata === call.calldata.toLowerCase()
      ? { calldata, note: call.note, expectedReturnBytes: call.expectedReturnBytes }
      : { calldata, note: call.note, returnShape: "chat-answer" },
  };
}

export function parseTokenId(target: ChatTarget, raw: string): bigint {
  return parseUint(raw, BigInt(target.call.input.token.max), { noun: "token ID" });
}

// Step 1 of TOKEN mode: read the token's stored message, reply, and seed.
export function prepareTokenRead(target: ChatTarget, raw: string): PreparedCallTarget {
  const { token } = target.call.input;
  return {
    slug: target.slug,
    address: token.address,
    call: {
      calldata: `${token.selector}${abiWord(parseTokenId(target, raw))}`.toLowerCase() as `0x${string}`,
      note: "",
      returnShape: "chat-exchange",
    },
  };
}

export function decodeTokenRead(bytes: string): ChatExchange | null {
  const decoded = hexToBytes(bytes);
  return decoded ? decodeChatExchange(decoded) : null;
}

export function decodeReplayAnswer(bytes: string): ChatExchange | null {
  const decoded = hexToBytes(bytes);
  return decoded ? decodeChatAnswer(decoded) : null;
}

// Step 2 of TOKEN mode: replay the stored message with the stored seed.
export function prepareTokenReplay(target: ChatTarget, exchange: ChatExchange): PreparedCallTarget {
  const prompt = new TextEncoder().encode(exchange.read);
  return replayTarget(target, encodeReplay(target.call.calldata.slice(0, 10), prompt, exchange.seed));
}

// CHAT mode: the visitor's words with a seed the browser picks.
export function prepareChatPrompt(target: ChatTarget, raw: string, seed: string): PreparedCallTarget {
  if (raw.length > 10_000) throw new Error("The input is too long.");
  const { maxBytes, tokenizer } = target.call.input.chat;
  if (tokenizer === "chatevm") {
    const check = inspectChatEvmPrompt(raw, maxBytes);
    if (!check.ok) throw new Error(check.error ?? "The message does not fit the model's window.");
  } else {
    if (!raw.trim()) throw new Error("Type a message for the model.");
  }
  const prompt = new TextEncoder().encode(raw);
  if (prompt.length > maxBytes) {
    throw new Error(`Use at most ${maxBytes} bytes of text.`);
  }
  return replayTarget(target, encodeReplay(target.call.calldata.slice(0, 10), prompt, seed));
}
