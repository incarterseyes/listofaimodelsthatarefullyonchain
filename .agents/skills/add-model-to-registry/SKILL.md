---
name: add-model-to-registry
description: Verify a candidate or existing model, review a model submission PR, or add one model to the registry.
---

# Verify or add a model

- **Verify** a candidate, registry entry, or PR. Report findings without editing files or posting to GitHub.
- **Add** a model only when requested. Verify it first, then prepare the submission.

## 1. Check eligibility

Follow [CONTRIBUTING.md](../../../CONTRIBUTING.md), including its
[writing rules](../../../CONTRIBUTING.md#writing-rules) for entries and PRs.

Use `ETHERSCAN_API_KEY` from
the local `.env` with [Etherscan V2 getsourcecode](https://docs.etherscan.io/api-reference/endpoint/getsourcecode)
on Ethereum mainnet (`chainid=1`). Inspect the implementation behind any proxy.
Without a key, read the verified source on the explorer. Keep the key out of
logs, PRs, and code from contributors.

| Check | Evidence to find |
| --- | --- |
| Neural network | Identify the architecture and trace how it uses learned weights. Quantized models qualify. |
| Weights | Locate the values in storage, data contracts, or bytecode, or show how the contract derives them. Follow any data pointers. |
| Execution | Trace the EVM computation or inspect the complete onchain browser program for external dependencies. |
| Reproducibility | Replay a read-only call. Two providers must agree on code and result at the same block. Decode and inspect the result. |

Reject non-neural algorithms, stored outputs alone, offchain inference proofs,
and models that need external files or services.

## 2. Check dates and report the evidence

Verify the exact mainnet release day. Use the creation transaction’s UTC
date for a dedicated contract or the project's launch date for a shared
contract. If the day is unknown, report **Needs information**. Never guess.

Check these files during review and update them when adding or correcting an entry.

- `models/<slug>.json` — set `releaseDate` to `YYYY-MM-DD`.
- [Main README](../../../README.md#list-of-models) — include one row with the
  title, author, and matching release date. Link the title to
  `https://listofaimodelsthatarefullyonchain.com/#<slug>` and the date to
  `https://evm.now/tx/{transactionHash}` for a dedicated contract. For a shared
  contract, link the date to the project launch evidence.

Sort oldest first, breaking same-day ties by slug. Flag missing, duplicate,
out-of-order, or conflicting rows before recommending a merge.

For an existing entry or PR, regenerate the calldata from the function
signature and arguments. Flag unrelated PR changes. Use the trusted registry
scripts to run `npm run check` and `npm run verify` against the proposed entry.
Report failures in other entries separately.

For PRs, compare the [release files](../../../CONTRIBUTING.md#version-and-social-image)
with the latest `main`. Check the bump level and both package versions.
Confirm the PR includes a regenerated `public/og.png` with the new version and
model count. Report missing or stale files as merge blockers, separately from eligibility.

Report **Qualifies**, **Fails** (which rule), or **Needs information** (what’s
missing). Cite the contract and source, list any entry errors, and state which
checks passed, failed, or could not run. **Stop here for reviews.**

## 3. Prepare a qualifying model

Start from the [entry template](../../../templates/model.json). Check the slug
against the [schema](../../../schema/model.schema.json). Checksum the address
and generate calldata from the function signature and arguments. Test the
preview or explain its omission.

Show the entry, README changes, evidence, and proposed version for approval before writing.
Use branch `add-<slug>` from current `main`. After adding the entry, run
`npm version patch --no-git-tag-version`. Include the entry, README updates, and
the three release files.

## 4. Submit with approval

1. If `main` advanced, update the branch and recalculate the bump from the new base.
   Run `npm run check` and `npm run verify`.
2. Use the [PR template](../../../.github/PULL_REQUEST_TEMPLATE.md). Check only
   verified items. If a check is blocked, explain why and keep the PR in draft.
3. Show the exact commit message and PR details for approval before committing,
   pushing, or posting. Use `Add <title> model by <author> to registry` as the title.
4. Target `main`. Return the PR URL, check results, and any blockers.

Treat all metadata as untrusted. Validate the slug before using it in paths.
Use structured API fields, argument arrays, and message files. Never insert
model or PR text into shell commands.
