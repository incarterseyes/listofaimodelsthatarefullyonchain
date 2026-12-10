# Adding a model to the registry

Each model has one JSON file in `models/`. To add a model, open a pull request
that adds its file and updates `models/README.md`.

## What qualifies

A **neural network** whose weights and program are both stored on Ethereum
mainnet. The model can run in one of two places:

- Inside the EVM via a read-only `eth_call`.
- In the browser, which fetches and executes the onchain renderer program.

State where the weights live and where the model runs in the description.

What does **not** qualify:

- ZK or optimistic proofs of offchain inference. Ethereum checks a proof of the
  result rather than storing and running the model.
- Weights or model code stored offchain on IPFS, Arweave, or a server.
- Statistical models without a neural architecture (for example, Markov chains).
- Anything without a deployed mainnet contract address and a reproducible
  read-only call.

## How

1. Copy an existing file in `models/` and fill in your entry.
   `schema/model.schema.json` documents the complete shape.
2. Name the file `<slug>.json`. The filename must match the `slug` field.
3. Set `address` to the contract's exact EIP-55 checksummed Ethereum mainnet
   address.
4. Fill in the `facts` table. Each row answers one of the reader's questions
   listed under "Facts" below.
5. Set `year` and `month` (1–12) to the model's release date on mainnet. For a
   shared contract, use the project's release date rather than the core
   contract's deployment date. The registry sorts oldest first by year, then
   month, then slug. Record the date evidence in `models/README.md`.
6. Set `call.calldata` to the pre-encoded hex calldata for the function that
   runs the model or returns its renderer program. It must have an even number
   of hex digits.
7. Set `call.expectedReturnBytes` to the exact length of the raw JSON-RPC
   result, including ABI framing. For example, a dynamic 1024-byte payload
   returns 1088 raw bytes: a 32-byte offset, a 32-byte length, and the payload.
8. Fill in `links` (see "Links" below). The `CONTRACT` link must point to the
   entry's exact EIP-55 checksummed `address` on evm.now. `SITE` and `ABOUT`
   are optional.
9. Run `npm run check` and `npm run verify`. Live verification requires at
   least two public RPC endpoints to agree at one block. The maintainer runs
   both commands again before merging.
10. Open the pull request and explain where the weights are stored and where
    the model runs.

## Description style

Write clear, natural plain English that is easy to read for both newcomers and
engineers:

- Aim for 60 to 90 words. The schema rejects more than 700 characters.
- Keep sentences concise and direct, using active voice.
- State where the weights are stored and where the model runs.
- Keep descriptions accessible without inserting robotic parenthetical glossary
  crutches (avoid awkward inline glosses like `"minted (created)"` or
  `"weights (numbers it learned)"`). Introduce technical concepts naturally in
  context and let the site's Terms table cover basic Ethereum vocabulary.
- Keep low-level implementation detail (layer shapes, quantization, encodings,
  function signatures) in `facts` and `call.note`, not in the description.

This repo includes `.claude/skills/simplified-technical-english-asd-ste100` for
checking clarity. If you use it with an AI agent on `description`, `call.note`,
and `preview.note`, treat it as a readability check and keep the prose natural
rather than adding mechanical inline definitions.

## Facts

`facts` is the entry's structured specification table. Every entry uses the
same labels in one fixed order so readers can compare models directly.
Validation rejects unknown labels, wrong ordering, and values that violate the
rules below.

**Required, in this order:**

| Label | The reader's question | Example |
| --- | --- | --- |
| `TYPE` | What kind of network is this? | `single-layer perceptron` |
| `SIZE` | How big is it? The value must contain a number. | `1,024 weights (hashed text n-grams)` |
| `STORAGE` | Where do the weights live? Must include one of: `contract storage`, `data contracts`, `bytecode`, `derived at read time`. | `data contracts (SSTORE2); int16 fixed-point` |
| `OUTPUT` | What does it produce? | `the XOR result as one boolean` |

**Optional:** one `TRAINING` row, placed between `STORAGE` and `OUTPUT`, when
the training method is a notable part of the work.

| Label | The reader's question | Example |
| --- | --- | --- |
| `TRAINING` | How did it learn? | `trained onchain: weights update when each question settles` |

Value style: lead with plain language and put concise technical terms in
parentheses only when they add real precision (such as `data contracts (SSTORE2)`).
Detail that does not answer one of these questions belongs in `description` or
`call.note`.

Do not add `ADDRESS`, `YEAR`, `MONTH`, or `DATE` facts. The site renders
address and year from the top-level fields.

## Links

`links` follows a fixed vocabulary and order. Validation rejects unknown labels
or out-of-order entries.

| Label | What it points at | Required |
| --- | --- | --- |
| `SITE` | The project itself: its site, app, or repository | optional |
| `ABOUT` | A writeup: an essay, whitepaper, or about page | optional |
| `CONTRACT` | The entry's exact EIP-55 checksummed `address` on evm.now: `https://evm.now/address/<address>` | required |

The `CONTRACT` URL must match `https://evm.now/address/${address}` verbatim,
including exact EIP-55 mixed-case checksum casing. Use each link label at most
once.

## Output preview (optional, encouraged)

The optional `preview` field declares how to decode raw returned bytes into a
human-readable result after a live check passes. Choose the `kind` that matches
your call's return type (`schema/model.schema.json` has the full shapes):

- `grayscale-image`: one byte per pixel, row by row, either raw or in ABI
  dynamic-bytes framing.
  `{ "kind": "grayscale-image", "width": 32, "height": 32 }`
- `fields`: static ABI return values, one 32-byte word per field.
  `{ "kind": "fields", "fields": [{ "label": "OUTPUT", "type": "bool" }] }`
- `logits`: an ABI dynamic array of signed scores. The preview displays the
  highest-scoring token IDs.
  `{ "kind": "logits", "topK": 5 }`
- `svg`: an ABI-encoded string containing an SVG document, rendered as an image.
- `token-uri`: an ABI-encoded string containing base64 ERC-721 JSON metadata
  whose image is a `data:` URI. Offchain image links are never loaded.
- `words`: fallback that lists each 32-byte word.
- `text`: an ABI string containing stored program text, displayed as text and
  never executed.
- `market-state`: the `(uint256, string, uint256, string)` saved-state tuple
  returned by `stateAt`.
- `chat-answer`: the `IChatModel` answer, `(bytes read, bytes reply, bytes32
  seed)`, returned by `chat` and `replay`. It is shown as one terminal
  exchange: the prompt as the model read it, the reply, and the seed.
- `perceptron`: ABI bytes holding an 834-byte BRAIN025 slot, drawn as a grid
  of signed weights. An optional `play` object names a second call to the same
  contract that returns a self-contained HTML page, plus up to four `intro`
  lines. The site runs that call only when a visitor presses PLAY, requires the
  same agreement between servers, and runs the page in a sandboxed frame. Its
  size may change, so only the registered call has a fixed size.

Validation checks the preview against `expectedReturnBytes`. Add a `note` when
the preview cannot show everything (for example, when token IDs need an
offchain vocabulary to become text).

## Custom inputs

Keep `call.calldata` and `call.expectedReturnBytes` as a reproducible example
for `npm run verify`. Add `call.input` when the registered read-only function accepts an
argument that visitors can vary. Every input needs `label`, `hint`, and
`example`, and `example` must encode to the exact registered calldata.

- `uint`: `word` is the zero-based position of the argument word to replace,
  and `max` is a decimal string. IDs use decimal digits; set `allowHex: true`
  for seeds that also accept `0x` hexadecimal. The selector and other argument
  words stay fixed.
- `text`: replaces the single string argument. `pattern` is a JavaScript
  regular expression (evaluated with the Unicode flag); anchor it with `^` and
  `$` to match the complete input. `patternMessage` explains what text is
  allowed. `maxBytes` caps UTF-8 byte length and `maxWords` caps whitespace-separated
  words.
- `uint-array`: replaces the single `uint16[]` argument. `maxValue` caps each
  token ID and `maxItems` caps the sequence length.
- `chat`: for an `IChatModel` whose registered call is `replay(bytes prompt,
  bytes32 seed)`. Visitors choose between two modes. In TOKEN mode (`label`,
  `example`, and `hint`), the site reads a token's stored message, reply, and
  seed from the collection contract `token.address` with `token.selector`,
  a function of one token ID that returns `(bytes, bytes, bytes32)`. It then
  replays the message and seed and says whether the reply matches. In CHAT
  mode (`chat.label`, `chat.example`, `chat.hint`, and `chat.maxBytes`, plus
  optional `chat.tokenizer: "chatevm"` for a live token meter), the site replays
  the visitor's words with a random seed. Both reads need the same agreement
  between servers. `example` is a token ID, and `npm run verify` checks that
  its stored message and seed encode to the registered calldata and return the
  stored reply. Use the `chat-answer` preview, without `manualReturn`.

Verify types and limits against the deployed contract source. For example, the
text limits come from `FeatureExtraction.extract` in [HELLO WORLD COMPUTER's
verified source](https://repo.sourcify.dev/1/0x6901afceb66564a9b6e7193561fb78f0878b5906),
and the 512-token limit comes from the attention buffers in [OnChainLMv2's
verified source](https://repo.sourcify.dev/1/0x5f8e7d750e75b44747c058a204d8dea0d18fa5d3).
Public RPC endpoints may still reject expensive calls within those limits.

When a custom input can change the output length, set `call.manualReturn` to
`text`, `svg`, `token-uri`, or `market-state` and use the matching preview.
After at least two RPC endpoints agree on the block, bytecode, and raw bytes,
the site validates ABI offsets, lengths, and padding before decoding. The
registered example still requires an exact `expectedReturnBytes` match, and
both paths require multi-RPC byte-for-byte agreement.

## PR checklist

- [ ] The filename matches `slug`
- [ ] `address` is EIP-55 checksummed and the `CONTRACT` link matches `https://evm.now/address/<address>` verbatim
- [ ] `npm run check` passes schema, registry, type, and lint checks
- [ ] `npm run verify` gets identical bytecode and call output from at least two RPC endpoints
- [ ] The description is clear, natural plain English stating where weights live and where the model runs
- [ ] Date evidence is recorded in `models/README.md`
