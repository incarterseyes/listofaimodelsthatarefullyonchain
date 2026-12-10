# CLAUDE.md

## What this is

A static registry site (listofaimodelsthatarefullyonchain.com) of neural
networks whose weights and inference/renderer code are stored entirely on
Ethereum mainnet. Every entry names an EIP-55 checksummed mainnet contract
`address` and a read-only `eth_call` that anyone — the site, `npm run verify`, or a
visitor's browser — can replay to verify the claim.

One qualification rule: both the weights and the inference/renderer program
are stored on Ethereum mainnet. The model can execute inside the EVM or in the
visitor's browser; each entry's description states which.

Editorial rules (deliberate, don't relitigate them in PRs): neural networks
only — statistical models such as Markov chains were reviewed and excluded;
ZK/optimistic proofs of offchain inference never qualify; IPFS/Arweave
pointers are not onchain storage. Full contributor rules: CONTRIBUTING.md.

## How it works

- `models/*.json` — the registry. One file per model; filename must equal the
  `slug` field. Model additions include the JSON and a linked date-evidence
  row in `models/README.md`, in chronological order.
- `schema/model.schema.json` — JSON Schema for entries. `lib/models.ts` layers
  extra invariants on top — fixed facts vocabulary (`TYPE`, `SIZE`, `STORAGE`,
  `OUTPUT` required plus optional `TRAINING`, in that order, with per-label
  value shapes), fixed `links` order (`SITE`, `ABOUT`, `CONTRACT`), and exact
  EIP-55 checksummed `CONTRACT` link matching `https://evm.now/address/<address>`
  verbatim — and fails the build on any violation.
- `lib/ethCall.ts` — verification core, framework-free JSON-RPC (no viem/ethers
  by design). It probes the hardcoded Ethereum mainnet RPC list (`RPC_URLS`),
  pins endpoints to one block hash, checks deployed bytecode, runs the call,
  and requires ≥2 endpoints to agree byte-for-byte with the entry's
  `expectedReturnBytes`. Used by both the browser UI and
  `scripts/verify-models.ts`.
- `lib/preview.ts` + `components/OutputPreview.tsx` — decode a verified
  result's bytes per the entry's declarative `preview` field (image, ABI
  fields, logits, raw words, SVG, token URI, text, market state, perceptron
  weights, chat answer) and render it after a successful check. A perceptron preview can
  add a PLAY call whose HTML page runs in a sandboxed iframe.
- `lib/callInput.ts` — validate and encode visitor inputs declared by
  `call.input`, keeping the registered contract and function fixed.
  `call.manualReturn` selects a variable-length output format for custom calls;
  `lib/abiReturn.ts` shares the byte/word decoders and validates ABI offsets,
  lengths, and padding. Custom output is validated after RPC agreement.
  Examples and `npm run verify` retain the exact `expectedReturnBytes` check. Both paths
  require byte-for-byte multi-RPC agreement.
- `lib/chatInput.ts` + `lib/chatevmTokenizer.ts` — the `chat` input for
  `IChatModel` entries (wired into `components/CallContractButton.tsx`): TOKEN
  mode reads a stored exchange from the collection contract the entry names,
  then replays it; CHAT mode replays the visitor's words with a random seed and
  optionally mirrors ChatEVM's 12-token BPE prompt window live.
- `app/` + `components/` — Next.js App Router, `output: "export"`, no server.
  The compact MS-DOS / SRCL terminal catalog and inline live checks live in
  `app/globals.css` and `components/`.
- `public/og.png` — static 1200×630 Open Graph social card.

## Commands

- `npm run check` — typecheck + lint + tests (the tests exercise the schema
  and registry invariants). Run before any commit.
- `npm run verify` — strict live verification of every entry against public
  RPCs. Requires network. There is no CI: the maintainer runs `check` and
  `verify` locally before merging any PR.
- `npm run build` — static export to `out/`.

## Conventions

- Every model requires `year` and `month` (1–12) for its mainnet release, no
  later than the current UTC month. Use the creation timestamp for a dedicated
  model contract and the project's release date for a shared contract, not the
  core contract's deployment. Sort by year, month, then slug for ties; the page
  displays only the year.
- `address` must be EIP-55 checksummed, and the required `CONTRACT` link must
  equal `https://evm.now/address/<address>` verbatim (exact checksum casing).
- Verify a new entry's address and calldata against a live node *before*
  adding it — never trust a README or project site for deployment claims.
- `NEXT_PUBLIC_SITE_URL` is set only for production builds (see `.env.example`)
  so preview builds don't claim the production domain.
- Byte-agreement across RPCs proves a reproducible call, not that the bytes
  implement the described architecture — keep site/README copy honest about
  this distinction.
- Write model descriptions, notes, and site copy in clear, natural plain
  English — concise, active, and accessible to newcomers without robotic
  parenthetical glossary crutches (e.g., avoid `"minted (created)"`). Put
  low-level technical specifics in `facts` and `call.note`. If running
  `.claude/skills/simplified-technical-english-asd-ste100`, use it as a
  clarity pass while keeping phrasing natural; see "Description style" in
  `CONTRIBUTING.md`.
