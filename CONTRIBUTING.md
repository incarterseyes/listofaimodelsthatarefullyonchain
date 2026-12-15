# Add a model

Submit one model per pull request. Include its JSON file, the main
README update, and the [three release files](#version-and-social-image).

## Does it qualify?

Ethereum mainnet or BNB Smart Chain mainnet must contain the complete
program that runs the neural network or renders its output. It can run in
the EVM or in a browser using only code and data from that chain. Set
`chain` to `bnb-smart-chain` for a BNB Smart Chain model; omit it for
Ethereum.

Training is optional. The program can read stored weights or derive them
from onchain data. The same data must always produce the same weights.
For example, [FEDERATION](models/federation.json) uses stored seeds, while
[THE MARKET IS TALKING](models/the-market-is-talking.json) uses market
snapshots recorded on Ethereum.

Check the deployed source and reproduce a read-only call. A stored result,
a proof of offchain inference, or a pointer to IPFS, Arweave, or a server
doesn’t qualify. Neither do non-neural algorithms.

## Create `models/<slug>.json`

Copy the [entry template](templates/model.json) to `models/<slug>.json`.
Replace every `<…>` placeholder. Match the filename to
the `slug`. The [schema](schema/model.schema.json) lists all field formats.

| Field | What to include |
| --- | --- |
| `description` | What the model does, how it gets its weights, and where it runs. Aim for 60–90 plain-English words, up to 700 characters. |
| `address` | Verify the mainnet contract address. Prefer EIP-55 capitalization. |
| `facts` | In order, use `TYPE`, `SIZE` (include a number), `STORAGE`, optional `TRAINING`, then `OUTPUT`. |
| `STORAGE` fact | Include one of `contract storage`, `data contracts`, `bytecode`, or `derived at read time`. |
| `links` | Optional `SITE` and `ABOUT`, then required `CONTRACT`. Use `https://evm.now/address/<address>` on Ethereum or `https://bscscan.com/address/<address>` on BNB Smart Chain, with the same capitalization as `address`. |
| `call` | Encode a reproducible example in `calldata`. Explain what it returns in `note`. |

### Optional inputs and previews

Add `call.input` if visitors can change an argument. Check the limits against
the contract. Make sure the example reproduces the registered call, then try
a second input. Choose a `preview` that decodes both results. See
[a text input](models/hello-world-computer.json) or [a chat replay](models/chatevm.json).

### Writing rules

Apply these rules to descriptions, notes, and pull requests.

- Use active voice.
- Keep sentences short and direct.
- Explain one idea per sentence.
- Use the same term for the same thing throughout.
- Write for readers new to Ethereum and machine learning. Keep technical details in `facts`.

## Record the release date and update the main README

Set `releaseDate` to the full mainnet release date (`YYYY-MM-DD`).
If you can’t verify the day, ask for evidence before submitting.

- **Dedicated contract** — use the creation transaction’s UTC date.
  Link to `https://evm.now/tx/{transactionHash}` with the full `0x` hash,
  or to `https://bscscan.com/tx/{transactionHash}` on BNB Smart Chain.
- **Shared contract** — use the project’s mainnet launch date. For example,
  [ARAGNATION](models/aragnation.json) launched on
  [February 6, 2023](https://www.artblocks.io/collection/aragnation-by-devi-parikh-and-abhishek-das)
  on an existing Art Blocks contract.

Add one row to the [main README](README.md#list-of-models) with the model’s
title, author, and matching release date. Link the title to
`https://listofaimodelsthatarefullyonchain.com/#<slug>` and the date to its
source. Sort oldest first, using the slug for same-day ties.

## Version and social image

Every PR includes a version bump. Choose the largest change in the PR.
These examples start from `1.1.0`.

| Bump | Example | Changes |
| --- | --- | --- |
| `patch` | `1.1.1` | New models, editorial changes, bug fixes |
| `minor` | `1.2.0` | New functionality or substantial interface improvements |
| `major` | `2.0.0` | Major redesign or fundamental changes to the registry |

Run `npm ci` once. After making your changes, run
`npm version patch --no-git-tag-version`. Substitute `minor` or `major` as needed.
This updates `package.json`, `package-lock.json`, and `public/og.png`.
Include all three files in the PR.

If another PR lands first, use the latest version on `main` as the starting point.
Use `npm run og` to refresh just the image without changing the version.

## Check and submit

- `npm run check` validates the entry format, catalog order, and release files.
- `npm run verify` checks that at least two public servers of the entry's
  chain agree on the contract code and call result at the same block.

These checks cannot establish that the code implements a neural network.
Use the [PR template](.github/PULL_REQUEST_TEMPLATE.md) to show reviewers
the architecture, weight source, execution path, and call you reproduced.
