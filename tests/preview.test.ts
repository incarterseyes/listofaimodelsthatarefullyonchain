import assert from "node:assert/strict";
import test from "node:test";
import { decodePreview, imageRgba } from "@/lib/preview";
import type { OutputPreview } from "@/lib/types";

function word(value: bigint): string {
  return BigInt.asUintN(256, value).toString(16).padStart(64, "0");
}

test("grayscale images decode raw and ABI-framed payloads", () => {
  const spec = { kind: "grayscale-image", width: 2, height: 2 } as const;
  const pixels = "00408cff";

  const raw = decodePreview(spec, `0x${pixels}`);
  assert.equal(raw?.kind, "image");
  assert.deepEqual(
    raw?.kind === "image" ? Array.from(raw.pixels) : [],
    [0, 64, 140, 255],
  );

  const framed = decodePreview(spec, `0x${word(32n)}${word(4n)}${pixels}`);
  assert.deepEqual(
    framed?.kind === "image" ? Array.from(framed.pixels) : [],
    [0, 64, 140, 255],
  );

  assert.equal(decodePreview(spec, `0x${pixels}00`), null);
});

test("RGB previews preserve channel order and add opaque alpha for the canvas", () => {
  const spec = { kind: "rgb-image", width: 2, height: 1 } as const;
  const pixels = Uint8Array.of(255, 0, 32, 0, 128, 255);
  for (const hex of ["0xff00200080ff", abiBytes(pixels)]) {
    const decoded = decodePreview(spec, hex);
    assert.ok(decoded?.kind === "image");
    assert.equal(decoded.heading, "2×1 RGB");
    assert.deepEqual(decoded.pixels, pixels);
    assert.deepEqual([...imageRgba(decoded)], [255, 0, 32, 255, 0, 128, 255, 255]);
  }
  const gray = decodePreview({ ...spec, kind: "grayscale-image" }, "0x0080");
  assert.ok(gray?.kind === "image");
  assert.deepEqual([...imageRgba(gray)], [0, 0, 0, 255, 128, 128, 128, 255]);
});

test("RGB previews reject wrong pixel counts, invalid offsets and dirty padding", () => {
  const spec = { kind: "rgb-image", width: 32, height: 32 } as const;
  const framed = abiBytes(new Uint8Array(3072));
  assert.equal(decodePreview(spec, framed)?.kind, "image");
  assert.equal(decodePreview(spec, framed.slice(0, -2)), null);
  assert.equal(decodePreview(spec, abiBytes(new Uint8Array(1024))), null);
  assert.equal(decodePreview(spec, `0x${word(64n)}${framed.slice(66)}`), null);
  const dirty = abiBytes(Uint8Array.of(1, 2, 3)).slice(0, -2) + "01";
  assert.equal(decodePreview({ ...spec, width: 1, height: 1 }, dirty), null);
});

test("grayscale images reject invalid ABI framing words", () => {
  const spec = { kind: "grayscale-image", width: 2, height: 2 } as const;
  const pixels = "00408cff";

  assert.equal(decodePreview(spec, `0x${word(64n)}${word(4n)}${pixels}`), null);
  assert.equal(decodePreview(spec, `0x${word(32n)}${word(5n)}${pixels}`), null);
  assert.equal(decodePreview(spec, `0x${word(0n)}${word(0n)}${pixels}`), null);
});

test("fields decode bools and signed integers", () => {
  const decoded = decodePreview(
    {
      kind: "fields",
      fields: [
        { label: "LABEL", type: "uint8" },
        { label: "CONFIDENCE", type: "int256" },
        { label: "FLAG", type: "bool" },
      ],
    },
    `0x${word(1n)}${word(-42n)}${word(0n)}`,
  );

  assert.deepEqual(decoded, {
    kind: "rows",
    heading: "RESULT",
    header: ["FIELD", "VALUE"],
    rows: [
      ["LABEL", "1"],
      ["CONFIDENCE", "-42"],
      ["FLAG", "false"],
    ],
  });
});

test("field values must fit their declared types", () => {
  for (const [type, value] of [["bool", 2n], ["uint8", 256n]] as const) {
    const spec = { kind: "fields" as const, fields: [{ label: "Field", type }] };
    assert.equal(decodePreview(spec, `0x${word(value)}`), null);
  }
});

test("field count must match the returned words", () => {
  const spec: OutputPreview = {
    kind: "fields",
    fields: [{ label: "OUTPUT", type: "bool" }],
  };
  assert.equal(decodePreview(spec, `0x${word(1n)}${word(1n)}`), null);
});

test("logits surface the top-k tokens in score order", () => {
  const values = [-3n, 7n, 0n, 7n, -1n];
  const hex = `0x${word(32n)}${word(BigInt(values.length))}${values
    .map(word)
    .join("")}`;

  const decoded = decodePreview({ kind: "logits", topK: 3 }, hex);

  assert.deepEqual(decoded, {
    kind: "rows",
    heading: "TOP 3 OF 5 TOKEN SCORES",
    header: ["TOKEN", "SCORE"],
    rows: [
      ["TOKEN 1", "7"],
      ["TOKEN 3", "7"],
      ["TOKEN 2", "0"],
    ],
  });

  assert.equal(decodePreview({ kind: "logits", topK: 3 }, `0x${word(64n)}${hex.slice(66)}`), null);
  const truncated = `0x${word(32n)}${word(6n)}${values.map(word).join("")}`;
  assert.equal(decodePreview({ kind: "logits", topK: 3 }, truncated), null);
});

function abiStringHex(text: string): string {
  const utf8 = Buffer.from(text, "utf8");
  const padded = Buffer.concat([
    utf8,
    Buffer.alloc((32 - (utf8.length % 32)) % 32),
  ]);
  return `0x${word(32n)}${word(BigInt(utf8.length))}${padded.toString("hex")}`;
}

test("svg previews decode ABI strings into data URIs", () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';
  const decoded = decodePreview({ kind: "svg" }, abiStringHex(svg));

  assert.equal(decoded?.kind, "figure");
  assert.equal(
    decoded?.kind === "figure" ? decoded.src : "",
    `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`,
  );

  assert.equal(decodePreview({ kind: "svg" }, abiStringHex("not svg")), null);
});

test("token-uri previews extract self-contained data images only", () => {
  const gif = "data:image/gif;base64,R0lGODlh";
  const uri = (image: string) =>
    `data:application/json;base64,${Buffer.from(
      JSON.stringify({ name: "GANPepe #1", image }),
      "utf8",
    ).toString("base64")}`;

  const decoded = decodePreview({ kind: "token-uri" }, abiStringHex(uri(gif)));
  assert.deepEqual(decoded, {
    kind: "figure",
    heading: "IMAGE",
    src: gif,
    caption: "GANPepe #1",
  });

  // An https image would be offchain content — must never render.
  assert.equal(
    decodePreview(
      { kind: "token-uri" },
      abiStringHex(uri("https://example.com/x.gif")),
    ),
    null,
  );
});

test("token-uri previews decode UTF-8 metadata without mojibake", () => {
  const gif = "data:image/gif;base64,R0lGODlh";
  const utf8Uri = `data:application/json;base64,${Buffer.from(
    JSON.stringify({ name: "陰XOR陽 · café", image: gif }),
    "utf8",
  ).toString("base64")}`;

  assert.deepEqual(
    decodePreview({ kind: "token-uri" }, abiStringHex(utf8Uri)),
    {
      kind: "figure",
      heading: "IMAGE",
      src: gif,
      caption: "陰XOR陽 · café",
    },
  );

  const invalidUtf8Uri = `data:application/json;base64,${Buffer.from([
    0x7b, 0xff, 0x7d,
  ]).toString("base64")}`;
  assert.equal(
    decodePreview({ kind: "token-uri" }, abiStringHex(invalidUtf8Uri)),
    null,
  );
});

test("words fall back to one row per 32-byte word", () => {
  const decoded = decodePreview({ kind: "words" }, `0x${word(0n)}${word(255n)}`);

  assert.deepEqual(decoded, {
    kind: "rows",
    heading: "2 × 32-BYTE WORDS",
    header: ["WORD", "VALUE"],
    rows: [
      ["WORD 0", `0x${word(0n)}`],
      ["WORD 1", `0x${word(255n)}`],
    ],
  });

  assert.equal(decodePreview({ kind: "words" }, "0x00"), null);
});

function brainSlot(overrides: Record<number, number> = {}): Uint8Array {
  const slot = new Uint8Array(834);
  slot.set(new TextEncoder().encode("BRAIN025"), 0);
  slot[8] = 1; // kind
  slot[9] = 3; // layout
  slot[10] = 80; // inputs
  slot[11] = 0; // hidden
  slot[12] = 10; // outputs
  slot[15] = 2; // rule
  slot[16] = 1; // relative vocabulary
  slot[17] = 5; // retina
  slot[18] = 94; // education count, little-endian
  slot[24] = 3; // IDLE <- bias>=1
  slot[24 + 80 + 16] = 0xfe; // TOWARD <- dx>=1: -2
  for (const [offset, value] of Object.entries(overrides)) slot[Number(offset)] = value;
  return slot;
}

function abiBytes(payload: Uint8Array): string {
  const hex = Array.from(payload, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `0x${word(32n)}${word(BigInt(payload.length))}${hex.padEnd(Math.ceil(payload.length / 32) * 64, "0")}`;
}

test("perceptron previews decode a BRAIN025 slot into signed weights", () => {
  const decoded = decodePreview({ kind: "perceptron" }, abiBytes(brainSlot()));
  assert.equal(decoded?.kind, "weights");
  if (decoded?.kind !== "weights") return;
  assert.equal(decoded.rows, 10);
  assert.equal(decoded.cols, 80);
  assert.equal(decoded.weights[0], 3);
  assert.equal(decoded.weights[80 + 16], -2);
  assert.equal(decoded.rowLabels[1], "TOWARD");
  assert.equal(decoded.colLabels[16], "dx>=1");
  assert.match(decoded.caption, /^94 lessons learned · 2 of 800 weights/);
});

test("perceptron previews reject a wrong marker, shape, or framing", () => {
  const spec = { kind: "perceptron" } as const;
  assert.equal(decodePreview(spec, abiBytes(brainSlot({ 0: 0x58 }))), null);
  assert.equal(decodePreview(spec, abiBytes(brainSlot({ 10: 64 }))), null);
  assert.equal(decodePreview(spec, abiBytes(brainSlot({ 16: 2 }))), null);
  assert.equal(decodePreview(spec, abiBytes(brainSlot().slice(0, 833))), null);
  const dirtyPadding = `${abiBytes(brainSlot()).slice(0, -2)}01`;
  assert.equal(decodePreview(spec, dirtyPadding), null);
});

test("html-page previews accept only an HTML document in an ABI string", () => {
  const encode = (text: string) => abiBytes(new TextEncoder().encode(text));
  const page = "<!doctype html><title>t</title>";
  const decoded = decodePreview({ kind: "html-page" }, encode(page));
  assert.deepEqual(decoded, { kind: "html", heading: "ONCHAIN PAGE", html: page });
  assert.equal(decodePreview({ kind: "html-page" }, encode("plain text")), null);
});

// replay("the model is the canvas", <token 14's seed>) on ChatEVM, as returned
// on mainnet.
const CHAT_WORDS = [
  word(32n),
  word(96n),
  word(160n),
  "4c6ea9c59151bb2fe32f904b688b489031dc51e097247e8319104bb2847ebee1",
  word(23n),
  "746865206d6f64656c206973207468652063616e766173000000000000000000",
  word(36n),
  "62726561642e2069742069732061726974686d6574696320796f752063616e20",
  "6561742e00000000000000000000000000000000000000000000000000000000",
];

test("chat-answer previews decode the IChatModel Answer tuple", () => {
  const decoded = decodePreview({ kind: "chat-answer" }, `0x${CHAT_WORDS.join("")}`);
  assert.deepEqual(decoded, {
    kind: "chat",
    heading: "REPLY",
    read: "the model is the canvas",
    reply: "bread. it is arithmetic you can eat.",
    seed: "0x4c6ea9c59151bb2fe32f904b688b489031dc51e097247e8319104bb2847ebee1",
  });
});

test("chat-answer previews reject bad offsets, padding, or length", () => {
  const spec = { kind: "chat-answer" } as const;
  const withWord = (index: number, value: string) =>
    `0x${CHAT_WORDS.map((current, i) => (i === index ? value : current)).join("")}`;
  assert.equal(decodePreview(spec, withWord(0, word(64n))), null);
  assert.equal(decodePreview(spec, withWord(1, word(128n))), null);
  assert.equal(decodePreview(spec, withWord(2, word(192n))), null);
  assert.equal(decodePreview(spec, withWord(8, `6561742e${"0".repeat(58)}01`)), null);
  assert.equal(decodePreview(spec, `0x${CHAT_WORDS.join("")}${word(0n)}`), null);
  assert.equal(decodePreview(spec, `0x${CHAT_WORDS.slice(0, 8).join("")}`), null);
});
