// Browser/Node port of ChatEVM's input pipeline (CC0-1.0, from ryley-o.eth's
// ChatEVM site): byte-level sanitize -> BPE -> at most 12 tokens. The onchain
// contract reverts TooLong() when bytes > 160, any pre-token > 24 characters,
// or BPE tokens > 12.

export const CHATEVM_READ_BYTES = 160;
export const CHATEVM_PROMPT_CAP = 12;
export const CHATEVM_MAX_PRE = 24;

// The 415 BPE merges of the shipping ChatEVM checkpoint (matches the onchain
// tokenizer table).
const MERGES: readonly [number, number][] = [[1,74],[1,66],[1,85],[74,79],[80,79],[83,70],[1,78],[73,70],[1,84],[73,66],[1,88],[80,86],[70,83],[1,67],[80,83],[1,79],[1,68],[1,71],[99,104],[97,84],[77,80],[70,84],[1,90],[1,72],[1,81],[77,77],[119,108],[100,72],[1,69],[1,101],[68,76],[77,70],[66,79],[106,85],[70,79],[112,80],[66,84],[1,80],[1,106],[117,127],[84,85],[66,85],[110,136],[74,85],[70,69],[97,85],[1,77],[103,70],[15,15],[99,80],[1,70],[73,80],[66,83],[98,79],[87,70],[97,79],[78,70],[98,102],[74,84],[68,70],[126,70],[83,80],[66,68],[77,90],[1,102],[66,90],[103,90],[85,74],[76,70],[85,73],[87,109],[80,102],[74,72],[80,69],[86,78],[99,73],[1,83],[125,80],[66,69],[66,72],[66,77],[70,71],[66,122],[77,69],[132,85],[1,111],[84,73],[111,85],[101,70],[112,70],[86,79],[120,133],[98,78],[70,77],[105,73],[1,117],[134,76],[169,73],[178,168],[105,80],[1,104],[145,15],[105,85],[103,100],[74,68],[134,71],[110,70],[191,184],[99,130],[123,83],[150,69],[78,74],[85,84],[164,101],[88,130],[85,104],[120,80],[103,80],[74,83],[107,130],[67,195],[114,111],[83,74],[84,109],[79,80],[106,100],[135,183],[143,74],[66,100],[85,109],[1,16],[118,85],[114,70],[99,83],[176,208],[107,231],[107,70],[121,77],[70,85],[74,122],[108,85],[135,151],[1,75],[113,80],[74,69],[86,85],[113,129],[1,76],[200,85],[84,70],[1,148],[1,73],[81,77],[166,124],[82,86],[98,84],[107,111],[194,85],[126,160],[70,81],[140,73],[113,101],[107,257],[172,155],[79,69],[147,89],[85,70],[1,86],[159,128],[113,222],[167,90],[105,78],[131,85],[66,78],[74,77],[86,137],[138,70],[80,76],[268,179],[107,236],[100,70],[101,156],[196,153],[1,128],[182,265],[1,251],[70,68],[85,83],[1,32],[66,165],[108,180],[109,84],[108,261],[131,69],[214,101],[81,85],[98,83],[69,80],[66,76],[98,67],[99,70],[66,153],[161,175],[106,79],[296,237],[121,158],[252,76],[89,85],[84,80],[159,85],[120,78],[114,66],[74,78],[1,165],[110,242],[213,170],[1,87],[112,278],[118,84],[81,70],[66,102],[66,81],[80,81],[249,225],[69,84],[221,88],[118,210],[147,267],[133,70],[99,300],[1,187],[170,70],[282,323],[100,76],[74,151],[98,85],[74,156],[224,165],[103,271],[85,88],[239,272],[129,84],[68,73],[144,129],[132,88],[244,322],[135,84],[83,90],[335,228],[345,185],[67,70],[114,102],[66,127],[74,137],[100,69],[66,140],[125,70],[258,284],[148,88],[99,74],[354,306],[150,90],[84,88],[68,80],[71,70],[76,84],[98,122],[234,84],[125,162],[74,101],[98,77],[163,166],[105,66],[101,72],[140,70],[150,359],[262,320],[128,325],[148,137],[230,338],[107,133],[86,122],[192,77],[221,85],[66,67],[120,375],[66,86],[32,32],[173,289],[176,70],[186,167],[81,81],[105,70],[105,162],[108,84],[105,128],[197,102],[293,85],[90,108],[186,304],[172,330],[132,250],[105,109],[86,77],[98,72],[279,185],[72,109],[1,237],[138,226],[100,84],[149,85],[86,84],[72,73],[1,158],[72,78],[310,256],[194,209],[158,88],[80,77],[229,190],[147,87],[149,160],[297,122],[99,286],[229,118],[340,124],[192,88],[392,256],[107,129],[86,83],[68,129],[102,295],[87,118],[107,352],[74,127],[68,222],[247,88],[69,162],[78,90],[372,109],[84,190],[107,287],[121,374],[186,88],[174,118],[113,104],[102,69],[104,90],[233,413],[159,210],[192,151],[113,328],[133,85],[99,88],[84,84],[247,180],[239,80],[103,170],[88,79],[74,128],[126,156],[110,90],[131,84],[172,124],[437,71],[376,446],[356,153],[243,380],[264,81],[110,80],[155,70],[77,117],[454,190],[244,351],[134,180],[72,77],[78,81],[263,122],[173,187],[112,254],[83,86],[105,68],[146,76],[179,90],[78,67],[234,91],[86,102],[146,80],[104,79],[133,84],[215,137],[1,131],[161,177],[405,79],[121,490],[417,131],[73,90],[90,80],[121,109],[114,487],[139,84],[101,69],[159,73],[326,362],[302,78],[206,461],[125,273],[110,195],[107,148],[158,78],[199,428],[171,67],[149,69],[98,74],[2,2]];

const CHARS = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).concat(["\n"]);
const CHAR_TO_ID = new Map(CHARS.map((char, i) => [char, i + 1]));
const ALLOWED_BYTES = new Set(
  "abcdefghijklmnopqrstuvwxyz0123456789 .,?!'+*=:/-".split("").map((char) => char.charCodeAt(0)),
);
const PRE_TOKEN = / ?[A-Za-z]+|[0-9]| ?[^A-Za-z0-9\s]+|\s+/g;

const MERGE_RANK = new Map<number, number>(
  MERGES.map(([a, b], index) => [a * 4096 + b, index]),
);
const VOCAB = new Map<number, string>(CHARS.map((char, i) => [i + 1, char]));
MERGES.forEach(([a, b], index) => {
  VOCAB.set(CHARS.length + 1 + index, `${VOCAB.get(a) ?? ""}${VOCAB.get(b) ?? ""}`);
});

function encodePiece(piece: string): number[] {
  const ids = Array.from(piece, (char) => CHAR_TO_ID.get(char)!);
  while (ids.length > 1) {
    let bestRank = Infinity;
    let bestIndex = -1;
    for (let i = 0; i < ids.length - 1; i += 1) {
      const rank = MERGE_RANK.get(ids[i] * 4096 + ids[i + 1]);
      if (rank !== undefined && rank < bestRank) {
        bestRank = rank;
        bestIndex = i;
      }
    }
    if (bestIndex === -1) break;
    ids.splice(bestIndex, 2, CHARS.length + 1 + bestRank);
  }
  return ids;
}

export function sanitizeChatEvm(
  raw: string,
  maxBytes = CHATEVM_READ_BYTES,
): { text: string; bytes: number; replaced: boolean } {
  const encoded = new TextEncoder().encode(raw);
  const sliced = encoded.subarray(0, maxBytes);
  let out = "";
  let inDisallowedRun = false;
  let replaced = false;
  for (let code of sliced) {
    if (code >= 65 && code <= 90) code += 32;
    else if (code < 32 || code === 127) code = 32;
    if (ALLOWED_BYTES.has(code)) {
      out += String.fromCharCode(code);
      inDisallowedRun = false;
    } else {
      replaced = true;
      if (!inDisallowedRun) {
        out += "?";
        inDisallowedRun = true;
      }
    }
  }
  return {
    text: out.replace(/ +/g, " ").replace(/^ +| +$/g, ""),
    bytes: encoded.length,
    replaced,
  };
}

export type ChatEvmFitReason = "empty" | "bytes" | "word" | "tokens";

export interface ChatEvmPromptCheck {
  sanitized: string;
  tokens: string[];
  bytes: number;
  maxBytes: number;
  maxTokens: number;
  longestWord: number;
  ok: boolean;
  reason: ChatEvmFitReason | null;
  error: string | null;
  note: string | null;
}

export function inspectChatEvmPrompt(
  raw: string,
  maxBytes = CHATEVM_READ_BYTES,
): ChatEvmPromptCheck {
  const { text: sanitized, bytes, replaced } = sanitizeChatEvm(raw, maxBytes);
  const tokens: string[] = [];
  let longestWord = 0;
  for (const part of sanitized.match(PRE_TOKEN) ?? []) {
    longestWord = Math.max(longestWord, part.length);
    for (const id of encodePiece(part.slice(0, CHATEVM_MAX_PRE))) {
      tokens.push(VOCAB.get(id) ?? "");
    }
  }

  let reason: ChatEvmFitReason | null = null;
  let error: string | null = null;
  if (!raw.trim()) {
    reason = "empty";
    error = "Type a message for the model.";
  } else if (bytes > maxBytes) {
    reason = "bytes";
    error = `${bytes} bytes: the limit is ${maxBytes}. Shorten the message.`;
  } else if (longestWord > CHATEVM_MAX_PRE) {
    reason = "word";
    error = `One word is longer than ${CHATEVM_MAX_PRE} characters. Shorten or split it.`;
  } else if (tokens.length > CHATEVM_PROMPT_CAP) {
    reason = "tokens";
    const over = tokens.length - CHATEVM_PROMPT_CAP;
    error = `${tokens.length} tokens: the model's window is ${CHATEVM_PROMPT_CAP} (about seven words). Cut ${over} ${over === 1 ? "token" : "tokens"}—the struck-through ones do not fit.`;
  }

  const note =
    !error && replaced
      ? "Characters outside a–z, 0–9, and basic punctuation become ? (the model reads plain ASCII)."
      : null;

  return {
    sanitized,
    tokens,
    bytes,
    maxBytes,
    maxTokens: CHATEVM_PROMPT_CAP,
    longestWord,
    ok: reason === null,
    reason,
    error,
    note,
  };
}
