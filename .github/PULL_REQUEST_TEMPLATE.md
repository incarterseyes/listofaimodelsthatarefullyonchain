<!-- See CONTRIBUTING.md for model requirements and version bump commands. -->

## What this adds

<!-- Summarize the change. For a model, explain where its weights live
     and where it runs (inside the EVM or in the browser). -->

## Checklist

- [ ] I bumped the version from the latest `main` in both `package.json` and `package-lock.json`
- [ ] I included `public/og.png` with the updated version and model count
- [ ] `npm run check` passes

## Model submissions

<!-- Omit this section for PRs that don't change models. -->

- [ ] The file name matches `slug`
- [ ] `releaseDate` records the verified mainnet release day (`YYYY-MM-DD`)
- [ ] I added the linked model title, author, and matching release date to the main README in chronological order
- [ ] The release date links to the creation transaction on evm.now or the shared contract project’s launch evidence
- [ ] `npm run verify` gets the same bytecode and the same call result from two RPC endpoints
- [ ] The CONTRACT link points at the entry's address on evm.now
- [ ] The description says where the weights are stored and where the model runs
