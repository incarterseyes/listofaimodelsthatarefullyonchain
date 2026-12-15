import type { DanKuContest } from "./danku";

export type PreviewFieldType = "bool" | "uint8" | "uint256" | "int256";

// The same format decodes examples and custom inputs.
export type OutputPreview =
  | { kind: "grayscale-image"; width: number; height: number; note?: string }
  | {
      kind: "rgb-image";
      width: number;
      height: number;
      note?: string;
      original?: { model: string; address: `0x${string}`; width: number; height: number };
    }
  | {
      kind: "fields";
      fields: { label: string; type: PreviewFieldType }[];
      note?: string;
    }
  | { kind: "int-array"; labels: string[]; note?: string }
  | { kind: "logits"; topK: number; note?: string }
  | { kind: "words"; note?: string }
  | { kind: "svg"; note?: string }
  | { kind: "token-uri"; note?: string }
  | { kind: "text"; note?: string }
  | { kind: "market-state"; note?: string }
  | {
      kind: "perceptron";
      note?: string;
      // An optional second call that returns a playable HTML page. The site
      // runs it only when the visitor asks, with the same agreement check.
      play?: { calldata: `0x${string}`; intro: string[] };
    }
  | { kind: "html-page"; note?: string }
  | { kind: "chat-answer"; note?: string };

// A stored chat exchange is an intermediate read, never a registry entry.
export type ReturnFormat = OutputPreview | { kind: "chat-exchange" };

type InputDetails = { label: string; example: string; hint: string };
export type CallInput = InputDetails & (
  | { kind: "uint"; word: number; min?: string; max: string; allowHex?: boolean }
  | { kind: "text"; maxBytes: number; maxWords: number; pattern: string; patternMessage: string }
  | { kind: "uint-array"; maxValue: number; maxItems: number }
  | {
      // An IChatModel entry whose registered call is replay(prompt, seed).
      // TOKEN mode (label, example, hint above) reads a token's stored
      // exchange from `token.address` and replays it. CHAT mode replays the
      // visitor's own words with a fresh random seed.
      kind: "chat";
      token: { address: `0x${string}`; selector: `0x${string}`; max: string };
      chat: InputDetails & { maxBytes: number; tokenizer?: "chatevm" };
    }
);

export interface ModelEntry {
  slug: string;
  title: string;
  author: string;
  releaseDate: string;
  address: `0x${string}`;
  facts: [string, string][];
  description: string;
  call: {
    calldata: `0x${string}`;
    note: string;
    input?: CallInput;
  };
  links: { label: string; url: string }[];
  preview?: OutputPreview;
  danku?: DanKuContest;
}

export type CallTarget = Pick<
  ModelEntry,
  "slug" | "address" | "call" | "preview"
>;

export type PreparedCallTarget = Omit<CallTarget, "preview"> & {
  preview?: ReturnFormat;
};
