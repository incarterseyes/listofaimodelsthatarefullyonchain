<!-- See CONTRIBUTING.md for model requirements and version bump commands. -->

## What this adds

<!-- Summarize the change in one or two sentences. -->

## Checklist

- [ ] I bumped the version from the latest `main` in both `package.json` and `package-lock.json`
- [ ] I included `public/og.png` with the updated version and model count
- [ ] `npm run check` passes

## Model submissions

<!-- Omit this section for PRs that don't change models. -->

Link to the verified source or onchain program. Name the relevant functions.

- **Architecture** — Which layers or operations implement the neural network?
- **Weights** — Where are they stored, or how does onchain code derive them?
- **Execution** — What runs in the EVM or browser? Where does it get its code and data?
- **Reproduction** — Which function and arguments did you call? At which block, and what did you observe?

- [ ] The file name matches `slug`
- [ ] `releaseDate` records the verified mainnet release day (`YYYY-MM-DD`)
- [ ] I added the linked model title, author, and matching release date to the main README in chronological order
- [ ] The release date links to the creation transaction on evm.now (BscScan for BNB Smart Chain) or the shared contract project’s launch evidence
- [ ] `npm run verify` gets the same bytecode and the same call result from two RPC endpoints
- [ ] The CONTRACT link points at the entry's address on evm.now (BscScan for BNB Smart Chain)
- [ ] The description explains how the model gets its weights and where it runs
