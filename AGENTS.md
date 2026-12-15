# Onchain Model Registry

A public registry of neural networks that run entirely onchain.

## Inclusion criteria

- Ethereum mainnet or BNB Smart Chain mainnet must contain the full
  inference or rendering program.
- Weights can be stored directly or derived deterministically from onchain
  data by onchain code. Training is optional.
- The model can run in the EVM or in the browser using code and
  data retrieved entirely from that chain.
- Offchain inference, external storage, and non-neural models do not qualify.

Use the [add-model-to-registry skill](.agents/skills/add-model-to-registry/SKILL.md)
to verify, review, or add a model. See [CONTRIBUTING.md](CONTRIBUTING.md)
for submission requirements.

## Development

- Preserve the static Next.js export. No backend or database.
- Keep chain interactions read-only and framework-independent. Each chain's
  chain ID, endpoints, and explorer live in `lib/chains.ts`.
- Run `npm run check` before committing.
- Run `npm run verify` when adding or modifying model entries.
- Run `npm run build` to verify the static export.

## Writing

Write in plain English for readers unfamiliar with Ethereum or
machine learning. Keep technical specifications in structured fields
and descriptions focused on what the model does and how it works.

## Verification

Inspect the contract source before accepting a model. A successful
contract call alone does not prove that a neural network exists.
