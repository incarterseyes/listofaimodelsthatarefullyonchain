import type { ReturnFormat } from "./types";
import { bytesToHex, decodeChatAnswer, decodeChatExchange, decodeMarketState, decodeStringReturn, hexToBytes, wordAt } from "./abiReturn";
import { decodeBrain025, INPUT_NAMES, SLOT_BYTES } from "./brain025";

// Decode once, after the endpoints agree, for both the CLI and the browser.
// Malformed output returns null and does not throw.

export type DecodedPreview =
  | { kind: "text"; heading: string; text: string }
  | {
      kind: "image";
      heading: string;
      width: number;
      height: number;
      channels: 1 | 3;
      pixels: Uint8Array;
    }
  | {
      kind: "rows";
      heading: string;
      header: [string, string];
      rows: [string, string][];
    }
  | {
      // A data: URI shown in an <img>. It is never an external URL, because
      // a preview must not start a network request other than the live check.
      kind: "figure";
      heading: string;
      src: string;
      caption?: string;
    }
  | {
      // Signed weights, one row for each output, one column for each input.
      kind: "weights";
      heading: string;
      rows: number;
      cols: number;
      weights: Int8Array;
      rowLabels: string[];
      colLabels: string[];
      caption: string;
    }
  | {
      // A self-contained HTML page decoded from the returned bytes. The page
      // runs in a sandboxed frame with an opaque origin.
      kind: "html";
      heading: string;
      html: string;
    }
  | {
      // One chat exchange: the prompt as the model read it, its reply, and
      // the seed that chose the reply's words.
      kind: "chat";
      heading: string;
      read: string;
      reply: string;
      seed: `0x${string}`;
    };

export function imageRgba({ pixels, channels }: Extract<DecodedPreview, { kind: "image" }>) {
  const rgba = new Uint8ClampedArray((pixels.length / channels) * 4);
  for (let src = 0, dst = 0; src < pixels.length; src += channels, dst += 4) {
    rgba[dst] = pixels[src];
    rgba[dst + 1] = channels === 3 ? pixels[src + 1] : pixels[src];
    rgba[dst + 2] = channels === 3 ? pixels[src + 2] : pixels[src];
    rgba[dst + 3] = 255;
  }
  return rgba;
}

function wordHex(bytes: Uint8Array, index: number): string {
  return `0x${bytesToHex(bytes.subarray(index * 32, index * 32 + 32))}`;
}

function base64Encode(text: string): string {
  const utf8 = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of utf8) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function decodePreview(
  preview: ReturnFormat,
  hex: string,
): DecodedPreview | null {
  const bytes = hexToBytes(hex);
  if (!bytes) return null;

  switch (preview.kind) {
    case "grayscale-image":
    case "rgb-image": {
      const channels = preview.kind === "rgb-image" ? 3 : 1;
      const size = preview.width * preview.height * channels;
      // Accept raw pixels or a dynamic bytes return. Older examples omit ABI padding.
      if (bytes.length !== size) {
        const end = 64 + size;
        if (
          (bytes.length !== end && bytes.length !== 64 + Math.ceil(size / 32) * 32) ||
          wordAt(bytes, 0) !== 32n ||
          wordAt(bytes, 32) !== BigInt(size) ||
          bytes.subarray(end).some((byte) => byte !== 0)
        ) return null;
      }
      return {
        kind: "image",
        heading: `${preview.width}×${preview.height} ${channels === 3 ? "RGB" : "GRAYSCALE"}`,
        width: preview.width,
        height: preview.height,
        channels,
        pixels: bytes.length === size ? bytes : bytes.subarray(64, 64 + size),
      };
    }

    case "fields": {
      if (bytes.length !== preview.fields.length * 32) return null;
      const rows: [string, string][] = [];
      for (const [index, { label, type }] of preview.fields.entries()) {
        const raw = wordAt(bytes, index * 32);
        if (type === "bool" && raw > 1n) return null;
        if (type === "uint8" && raw > 255n) return null;
        const value = type === "int256" ? BigInt.asIntN(256, raw) : raw;
        rows.push([label, type === "bool" ? String(value === 1n) : value.toString()]);
      }
      return {
        kind: "rows",
        heading: "RESULT",
        header: ["FIELD", "VALUE"],
        rows,
      };
    }

    case "int-array": {
      const count = preview.labels.length;
      if (bytes.length !== 64 + 32 * count || wordAt(bytes, 0) !== 32n || wordAt(bytes, 32) !== BigInt(count)) {
        return null;
      }
      return {
        kind: "rows",
        heading: "MODEL OUTPUT",
        header: ["OUTPUT", "VALUE"],
        rows: preview.labels.map((label, i) => [
          label, BigInt.asIntN(256, wordAt(bytes, 64 + i * 32)).toString(),
        ]),
      };
    }

    case "logits": {
      // ABI dynamic array of signed integers: offset word, length word,
      // then one 32-byte word per logit.
      if (bytes.length < 96 || bytes.length % 32 !== 0) return null;
      const count = wordAt(bytes, 32);
      if (wordAt(bytes, 0) !== 32n || count > 1_000_000n || bytes.length !== 64 + Number(count) * 32) {
        return null;
      }
      const logits = Array.from({ length: Number(count) }, (_, index) => ({
        token: index,
        value: BigInt.asIntN(256, wordAt(bytes, (2 + index) * 32)),
      }));
      logits.sort((a, b) => (b.value > a.value ? 1 : b.value < a.value ? -1 : 0));
      return {
        kind: "rows",
        heading: `TOP ${preview.topK} OF ${count} TOKEN SCORES`,
        header: ["TOKEN", "SCORE"],
        rows: logits
          .slice(0, preview.topK)
          .map(({ token, value }) => [`TOKEN ${token}`, value.toString()]),
      };
    }

    case "words": {
      if (bytes.length === 0 || bytes.length % 32 !== 0) return null;
      const count = bytes.length / 32;
      return {
        kind: "rows",
        heading: `${count} × 32-BYTE WORDS`,
        header: ["WORD", "VALUE"],
        rows: Array.from({ length: count }, (_, index): [string, string] => [
          `WORD ${index}`,
          wordHex(bytes, index),
        ]),
      };
    }

    case "svg": {
      const svg = decodeStringReturn(bytes);
      if (!svg || !svg.trimStart().startsWith("<svg")) return null;
      // Shown in an <img>. There, browsers do not run scripts in the SVG and
      // do not load external resources that it names.
      return {
        kind: "figure",
        heading: "IMAGE",
        src: `data:image/svg+xml;base64,${base64Encode(svg)}`,
      };
    }

    case "token-uri": {
      const uri = decodeStringReturn(bytes);
      const prefix = "data:application/json;base64,";
      if (!uri || !uri.startsWith(prefix)) return null;
      let metadata: unknown;
      try {
        const raw = Uint8Array.from(atob(uri.slice(prefix.length)), (c) =>
          c.charCodeAt(0),
        );
        const jsonText = new TextDecoder("utf-8", { fatal: true }).decode(raw);
        metadata = JSON.parse(jsonText);
      } catch {
        return null;
      }
      if (!metadata || typeof metadata !== "object") return null;
      const record = metadata as Record<string, unknown>;
      const image = record.image;
      // Only an image in a data: URI qualifies. An https image is offchain
      // content, so the page must not fetch it or show it.
      if (typeof image !== "string" || !image.startsWith("data:image/")) {
        return null;
      }
      return {
        kind: "figure",
        heading: "IMAGE",
        src: image,
        caption: typeof record.name === "string" ? record.name : undefined,
      };
    }
    case "text": {
      const text = decodeStringReturn(bytes);
      return text === null ? null : { kind: "text", heading: "PROGRAM CODE", text };
    }
    case "perceptron": {
      // ABI dynamic bytes: a 32-byte offset (32), a 32-byte length (834),
      // then the slot padded with zeros to a whole word.
      const padded = Math.ceil(SLOT_BYTES / 32) * 32;
      if (
        bytes.length !== 64 + padded ||
        wordAt(bytes, 0) !== 32n ||
        wordAt(bytes, 32) !== BigInt(SLOT_BYTES) ||
        bytes.subarray(64 + SLOT_BYTES).some((byte) => byte !== 0)
      ) return null;
      const brain = decodeBrain025(bytes.subarray(64, 64 + SLOT_BYTES));
      if (!brain) return null;
      const set = brain.weights.filter((weight) => weight !== 0).length;
      return {
        kind: "weights",
        heading: `${brain.rows}×${brain.cols} PERCEPTRON WEIGHTS`,
        rows: brain.rows,
        cols: brain.cols,
        weights: brain.weights,
        rowLabels: brain.actions,
        colLabels: INPUT_NAMES,
        caption: `${brain.education} lessons learned · ${set} of ${brain.weights.length} weights changed from zero`,
      };
    }
    case "html-page": {
      const html = decodeStringReturn(bytes);
      if (html === null || !/^\s*<!doctype html/i.test(html)) return null;
      return { kind: "html", heading: "ONCHAIN PAGE", html };
    }
    case "chat-exchange":
    case "chat-answer": {
      const answer = preview.kind === "chat-exchange" ? decodeChatExchange(bytes) : decodeChatAnswer(bytes);
      return answer === null ? null : { kind: "chat", heading: "REPLY", ...answer };
    }
    case "market-state": {
      const state = decodeMarketState(bytes);
      if (!state) return null;
      return {
        kind: "rows",
        heading: "SAVED MODEL STATE",
        header: ["FIELD", "VALUE"],
        rows: [
          ["INPUT BLOCK", state.inputBlock],
          ["INPUTS", state.inputs || "No saved inputs"],
          ["MOOD BLOCK", state.moodBlock],
          ["MOOD", state.mood || "No saved mood"],
        ],
      };
    }
  }
}
