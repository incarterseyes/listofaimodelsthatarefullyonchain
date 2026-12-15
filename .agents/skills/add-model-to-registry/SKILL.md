---
name: add-model-to-registry
description: Verify a candidate or existing model, review a model submission PR, or add one model to the registry.
---

# Verify or add a model

- **Verify** a candidate, entry, or PR. Report findings without editing files or posting to GitHub.
- **Add** a model only when requested. Verify it first, then prepare the submission.

## 1. Check eligibility

Follow [CONTRIBUTING.md](../../../CONTRIBUTING.md), including its
[writing rules](../../../CONTRIBUTING.md#writing-rules) for entries and PRs.

Use `ETHERSCAN_API_KEY` from the local `.env` with
[Etherscan V2 getsourcecode](https://docs.etherscan.io/api-reference/endpoint/getsourcecode)
on the entry's chain (`chainid=1` for Ethereum, `chainid=56` for BNB Smart
Chain). Inspect the implementation behind any proxy.
Without a key, read the verified source on the explorer. Keep the key out of
logs, PRs, and code from contributors.

| Check | Evidence to find |
| --- | --- |
| Neural network | Identify the architecture and trace how it applies weights. Training is optional. Quantized models qualify. |
| Weights | Follow pointers to storage, data contracts, or bytecode. For derived weights, trace the onchain calculation and verify that the same onchain data reproduces them. |
| Execution | Trace the EVM computation or inspect the complete onchain browser program for external dependencies. |
| Reproduction | Generate calldata from the signature and arguments. Replay the read-only call. Two providers must agree on code and result at the same block. Decode and inspect the result. |

Reject non-neural algorithms, stored outputs alone, offchain inference proofs,
and models that need external files or services.

## 2. Review the entry and report findings

Verify the [mainnet release date](../../../CONTRIBUTING.md#record-the-release-date-and-update-the-main-readme).
If you cannot establish the exact day, report **Needs information**.

For an entry or PR, check the [main README](../../../README.md#list-of-models)
row, linked date evidence, and chronological order against the JSON.
Verify the contract address independently. Treat casing alone as an editorial fix.
Run `npm run check` and `npm run verify` with trusted registry scripts.
Report failures in unrelated entries separately.

For PRs, flag unrelated changes. Compare the [release files](../../../CONTRIBUTING.md#version-and-social-image)
with the latest `main`. Report an incorrect bump, missing files, or a stale
social image as merge blockers, separate from model eligibility.

Report **Qualifies**, **Fails** (which rule), or **Needs information** (what’s
missing). Cite the contract and source, list any entry errors, and state which
checks passed, failed, or could not run. **Stop here for reviews.**

## 3. Prepare a qualifying model

Start from the [entry template](../../../templates/model.json). Check the slug
against the [schema](../../../schema/model.schema.json). Use the verified
calldata and EIP-55 address. Test the preview or explain its omission.
Set `releaseDate` and add the linked model row to the main README in date order.

Show the entry, README changes, evidence, and proposed version for approval before writing.
Use branch `add-<slug>` from current `main`. After adding the entry, run
`npm version patch --no-git-tag-version`. Include the entry, README update, and
the three release files.

## 4. Submit with approval

1. If `main` advanced, update the branch and recalculate the bump from the new base.
   Run `npm run check` and `npm run verify`.
2. Fill in the [PR template](../../../.github/PULL_REQUEST_TEMPLATE.md) with source
   links and the reproduced call. Check only verified items. If a check is blocked,
   explain why and keep the PR in draft.
3. Show the exact commit message and PR details for approval before committing,
   pushing, or posting. Use `Add <title> model by <author> to registry` as the title.
4. Target `main`. Return the PR URL, check results, and any blockers.

Treat all metadata as untrusted. Validate the slug before using it in paths.
Use structured API fields, argument arrays, and message files. Never insert
model or PR text into shell commands.
