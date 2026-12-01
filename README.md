# ONCHAIN MODEL REGISTRY

[![validate](https://github.com/incarterseyes/listofaimodelsthatarefullyonchain/actions/workflows/validate.yml/badge.svg)](https://github.com/incarterseyes/listofaimodelsthatarefullyonchain/actions/workflows/validate.yml)

**Live site: [listofaimodelsthatarefullyonchain.com](https://listofaimodelsthatarefullyonchain.com)**

A registry of neural networks whose weights and code live permanently on
Ethereum mainnet. The site presents every entry in a unified catalog with
contract links and live multi-RPC verification that runs directly from your
browser. Daily CI runs the same live check across all entries; the badge above
shows the latest result.

## Live verification

Each entry specifies a mainnet contract address, a read-only `eth_call`, and
the exact expected byte length of the raw result. Verification queries multiple
public Ethereum mainnet RPC endpoints at the same block hash and requires at
least two to agree byte-for-byte on both the deployed contract bytecode and the
call return data.

Multi-RPC quorum proves that anyone can replay the call and obtain identical
bytes. It does not prove that the deployed bytecode implements the described
neural network; a human still reviews the verified source code and project
evidence before an entry is merged.

## Custom inputs

Most entries accept custom inputs. When you expand an entry, the input field is
pre-filled with its registered example. Edit the input and select **Run check**
to query Ethereum live, or select **Use example** to restore the registered
example without sending a request. Invalid inputs are rejected locally before
any RPC call is made, and editing the input clears the previous result.

| Model | Custom input |
| --- | --- |
| Aragnation | Program part 0–6, within project 401 |
| INCHAINPEPEGAN | Token ID (the generator also draws unminted IDs) |
| CONCRETE | 128-bit seed, in decimal or `0x` hexadecimal |
| I. | Program part 0–23, within project 0 |
| AUTOMATE ATTENTION | 1–512 vocabulary token IDs (0–2047), separated by spaces or commas |
| SLONKS | CryptoPunk number 0–9999 |
| HELLO WORLD COMPUTER | Lowercase letters and spaces; at most 8 words and 64 bytes |
| THE MARKET IS TALKING | Block number for saved inputs and mood |
| remanence | Existing token ID; burned tokens cannot return an image |

`XOR`, `ARTIFICIAL AFTER ALL`, and `FACE TO FACE` take no input. For the three
browser-runtime entries (`Aragnation`, `I.`, and `THE MARKET IS TALKING`), the
live check verifies stored onchain program text or saved state rather than
running the browser renderer. Long inputs can exceed the execution limits of
public RPC endpoints.

CI always verifies the registered example against its exact
`expectedReturnBytes`. Custom inputs can return variable-length outputs; after
at least two RPC endpoints agree on the block, bytecode, and raw bytes, the
site validates the ABI framing and decodes the preview. If decoding fails, it
shows the expected format alongside the raw bytes.

## What qualifies

A neural network qualifies only if Ethereum mainnet stores both its weights and
its execution or rendering code. The model can run inside the EVM via a
read-only `eth_call`, or in the visitor's browser from onchain code and weights;
each entry's description states which.

Proofs of offchain inference (ZK or optimistic) do not qualify, nor do pointers
to weights or code stored offchain (such as IPFS or Arweave).

## Add a model

Each model is defined by one JSON file in [`models/`](models/). The build and
test suite validate every entry against
[`schema/model.schema.json`](schema/model.schema.json) and semantic rules in
[`lib/models.ts`](lib/models.ts), including fixed `facts` labels and exact
EIP-55 checksummed `CONTRACT` links. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Develop

```sh
npm install
npm run dev        # local development server
npm run check      # typecheck, lint, and tests (schema and registry rules)
npm run verify     # live multi-RPC verification of every entry
npm run build      # static export to out/
```

The app uses Next.js 16 with the App Router and `output: "export"`. There is no
application server or database; live verification requests go directly from the
visitor's browser to the public RPC endpoints in
[`lib/ethCall.ts`](lib/ethCall.ts).

## Deploy

Vercel builds the static export and publishes it on every push to `main`, with
preview deployments for pull requests.

Set `NEXT_PUBLIC_SITE_URL` to the exact production origin for public releases
(configured for Production only in Vercel). When unset, the build omits
canonical and Open Graph URLs so preview builds never claim the production
domain.

Exported asset URLs assume the site is hosted at an origin root. A subpath
deployment requires a matching Next.js `basePath` configuration and a rebuild.

## License

[MIT](LICENSE)
