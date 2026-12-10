// Strict decoders for the variable-length results of custom inputs. The
// offsets, the payload lengths, the padding, and the complete encoded size
// must all agree.
const MAX_RETURN_BYTES = 10_000_000;

export function hexToBytes(hex: string): Uint8Array | null {
  if (
    hex.length > MAX_RETURN_BYTES * 2 + 2 ||
    hex.length % 2 !== 0 ||
    !/^0x[0-9a-fA-F]*$/.test(hex)
  ) return null;
  const bytes = new Uint8Array((hex.length - 2) / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = Number.parseInt(hex.slice(2 + i * 2, 4 + i * 2), 16);
  }
  return bytes;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function abiWord(value: bigint): string {
  return value.toString(16).padStart(64, "0");
}

// Read a 32-byte ABI word at a byte offset. Callers check the buffer bounds.
export function wordAt(bytes: Uint8Array, offset: number): bigint {
  let word = 0n;
  for (let i = offset; i < offset + 32; i++) word = (word << 8n) | BigInt(bytes[i]);
  return word;
}

function stringAt(bytes: Uint8Array, offset: number): { value: string; end: number } | null {
  if (offset + 32 > bytes.length) return null;
  const length = wordAt(bytes, offset);
  if (length > BigInt(MAX_RETURN_BYTES)) return null;
  const end = offset + 32 + Math.ceil(Number(length) / 32) * 32;
  if (end > bytes.length) return null;
  if (bytes.subarray(offset + 32 + Number(length), end).some((byte) => byte !== 0)) return null;
  try {
    return {
      value: new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(offset + 32, offset + 32 + Number(length))),
      end,
    };
  } catch {
    return null;
  }
}

export function decodeStringReturn(bytes: Uint8Array): string | null {
  if (bytes.length > MAX_RETURN_BYTES || bytes.length < 64 || wordAt(bytes, 0) !== 32n) return null;
  const decoded = stringAt(bytes, 32);
  return decoded && decoded.end === bytes.length ? decoded.value : null;
}

export interface ChatExchange {
  read: string;
  reply: string;
  seed: `0x${string}`;
}

// A (bytes read, bytes reply, bytes32 seed) tuple whose head starts at
// `tuple`: two offsets relative to the tuple, the seed, then both payloads.
function decodeChatTuple(bytes: Uint8Array, tuple: number): ChatExchange | null {
  if (bytes.length > MAX_RETURN_BYTES || bytes.length < tuple + 160) return null;
  if (wordAt(bytes, tuple) !== 96n) return null;
  const read = stringAt(bytes, tuple + 96);
  if (!read || wordAt(bytes, tuple + 32) !== BigInt(read.end - tuple)) return null;
  const reply = stringAt(bytes, read.end);
  if (!reply || reply.end !== bytes.length) return null;
  return { read: read.value, reply: reply.value, seed: `0x${bytesToHex(bytes.subarray(tuple + 64, tuple + 96))}` };
}

// The IChatModel Answer struct that chat and replay return: one dynamic
// tuple, so an offset word (32) comes before the tuple head.
export function decodeChatAnswer(bytes: Uint8Array): ChatExchange | null {
  if (bytes.length < 32 || wordAt(bytes, 0) !== 32n) return null;
  return decodeChatTuple(bytes, 32);
}

// The same three values returned as separate return values, as a chat
// collection's exchange(tokenId) returns them: the head starts at byte 0.
export function decodeChatExchange(bytes: Uint8Array): ChatExchange | null {
  return decodeChatTuple(bytes, 0);
}

export function decodeMarketState(bytes: Uint8Array): { inputBlock: string; inputs: string; moodBlock: string; mood: string } | null {
  if (bytes.length > MAX_RETURN_BYTES || bytes.length < 192 || wordAt(bytes, 32) !== 128n) return null;
  const inputs = stringAt(bytes, 128);
  if (!inputs || wordAt(bytes, 96) !== BigInt(inputs.end)) return null;
  const mood = stringAt(bytes, inputs.end);
  if (!mood || mood.end !== bytes.length) return null;
  return {
    inputBlock: wordAt(bytes, 0).toString(),
    inputs: inputs.value,
    moodBlock: wordAt(bytes, 64).toString(),
    mood: mood.value,
  };
}
