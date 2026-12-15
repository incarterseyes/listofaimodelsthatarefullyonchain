import { abiWord, bytesToHex } from "./abiReturn";
import type { CallInput, CallTarget, PreparedCallTarget } from "./types";

export const UINT256_MAX = (1n << 256n) - 1n;

export function parseUint(
  raw: string,
  max: bigint,
  options: { min?: bigint; allowHex?: boolean; noun?: string } = {},
): bigint {
  const { min = 0n, allowHex = false, noun = "whole number" } = options;
  const value = raw.trim();
  const pattern = allowHex ? /^(?:[0-9]+|0x[0-9a-fA-F]+)$/ : /^[0-9]+$/;
  if (value.length > 78 || !pattern.test(value)) {
    throw new Error(allowHex
      ? `Enter a ${noun}, or a hexadecimal number that starts with 0x.`
      : `Enter a ${noun}, using digits only.`);
  }
  const number = BigInt(value);
  if (number < min || number > max || number > UINT256_MAX) {
    throw new Error(`Enter a ${noun === "whole number" ? "value" : noun} from ${min} to ${max}.`);
  }
  return number;
}

function encodeInput(calldata: `0x${string}`, input: CallInput, raw: string): `0x${string}` {
  const selector = calldata.slice(0, 10);
  if (input.kind === "uint") {
    const value = parseUint(raw, BigInt(input.max), { min: BigInt(input.min ?? "0"), allowHex: input.allowHex });
    const start = 10 + input.word * 64;
    if (start + 64 > calldata.length) throw new Error("The entry has an invalid input position.");
    return `${calldata.slice(0, start)}${abiWord(value)}${calldata.slice(start + 64)}` as `0x${string}`;
  }
  if (input.kind === "text") {
    // Keep exactly what the visitor typed. Each entry defines its own alphabet
    // and error message. The registry checks each pattern when it loads.
    if (!new RegExp(input.pattern, "u").test(raw)) {
      throw new Error(input.patternMessage);
    }
    const bytes = new TextEncoder().encode(raw);
    if (bytes.length > input.maxBytes) throw new Error(`Use at most ${input.maxBytes} bytes of text.`);
    const wordCount = raw.trim() ? raw.trim().split(/\s+/u).length : 0;
    if (wordCount > input.maxWords) throw new Error(`Use at most ${input.maxWords} words.`);
    const hex = bytesToHex(bytes);
    return `${selector}${abiWord(32n)}${abiWord(BigInt(bytes.length))}${hex.padEnd(Math.ceil(bytes.length / 32) * 64, "0")}` as `0x${string}`;
  }
  if (input.kind === "chat") {
    // A chat input needs a token read or a random seed first; lib/chatInput.ts
    // prepares those calls.
    throw new Error("A chat input is prepared by lib/chatInput.ts.");
  }
  const value = raw.trim();
  if (!/^\d+(?:(?:\s*,\s*|\s+)\d+)*$/.test(value)) {
    throw new Error("Enter token IDs separated by spaces or commas.");
  }
  const tokens = value.split(/[\s,]+/);
  if (tokens.length > input.maxItems) throw new Error(`Use at most ${input.maxItems} token IDs.`);
  const values = tokens.map((token) => parseUint(token, BigInt(input.maxValue)));
  return `${selector}${abiWord(32n)}${abiWord(BigInt(values.length))}${values.map(abiWord).join("")}` as `0x${string}`;
}

// Both contracts implement pixels(uint256). Reuse the encoded ID even for custom inputs.
export function prepareOriginal(target: PreparedCallTarget): PreparedCallTarget | undefined {
  if (target.preview?.kind !== "rgb-image" || !target.preview.original) return;
  const { address, width, height } = target.preview.original;
  return { ...target, address, preview: { kind: "rgb-image", width, height } };
}

export function prepareCall(target: CallTarget, raw: string): PreparedCallTarget {
  const input = target.call.input;
  if (!input) return target;
  if (raw.length > 10_000) throw new Error("The input is too long.");
  const calldata = encodeInput(target.call.calldata, input, raw);
  return { ...target, call: { calldata, note: target.call.note } };
}
