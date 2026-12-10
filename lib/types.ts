export type PreviewFieldType = "bool" | "uint8" | "uint256" | "int256";

// Declares how to decode the returned bytes of a passed live check into a
// preview that a person can read. components/OutputPreview.tsx shows it.
export type OutputPreview =
  | { kind: "grayscale-image"; width: number; height: number; note?: string }
  | {
      kind: "fields";
      fields: { label: string; type: PreviewFieldType }[];
      note?: string;
    }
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
  | { kind: "chat-answer"; note?: string }
  // Internal: the (bytes read, bytes reply, bytes32 seed) values that a chat
  // collection stores for each token. Entries cannot declare it; a chat input
  // uses it to check the token read before it replays the exchange.
  | { kind: "chat-exchange"; note?: string };

export type ReturnShape =
  | "text"
  | "svg"
  | "token-uri"
  | "market-state"
  | "html-page"
  | "chat-answer"
  | "chat-exchange";

type InputDetails = { label: string; example: string; hint: string };
export type CallInput = InputDetails & (
  | { kind: "uint"; word: number; max: string; allowHex?: boolean }
  | { kind: "text"; maxBytes: number; maxWords: number; pattern: string; patternMessage: string }
  | { kind: "uint-array"; maxValue: number; maxItems: number }
  | {
      // An IChatModel entry whose registered call is replay(prompt, seed).
      // TOKEN mode (label, example, hint above) reads a token's stored
      // exchange from `token.address` and replays it. CHAT mode replays the
      // visitor's own words with a fresh random seed.
      kind: "chat";
      maxBytes: number;
      token: { address: `0x${string}`; selector: `0x${string}`; max: string };
      chat: InputDetails;
    }
);

export interface ModelEntry {
  slug: string;
  title: string;
  author: string;
  year: number;
  month: number;
  address: `0x${string}`;
  facts: [string, string][];
  description: string;
  call: {
    calldata: `0x${string}`;
    expectedReturnBytes: number;
    note: string;
    input?: CallInput;
    // A custom input can change the length of the encoded result. `npm run verify`
    // still checks the exact expectedReturnBytes of the registered example above.
    manualReturn?: ReturnShape;
  };
  links: { label: string; url: string }[];
  preview?: OutputPreview;
}

export type CallTarget = Pick<
  ModelEntry,
  "slug" | "address" | "call" | "preview"
>;

export type PreparedCallTarget = Omit<CallTarget, "call"> & {
  call: { calldata: `0x${string}`; note: string } & (
    | { expectedReturnBytes: number; returnShape?: never }
    | { expectedReturnBytes?: never; returnShape: ReturnShape }
  );
};
