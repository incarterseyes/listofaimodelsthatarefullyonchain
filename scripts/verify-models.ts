import { describeResult, performCall, type CallResult } from "@/lib/ethCall";
import { prepareOriginal } from "@/lib/callInput";
import { prepareSubmission } from "@/lib/danku";
import { loadModels } from "@/lib/models";
import {
  isChatTarget,
  prepareTokenRead,
  prepareTokenReplay,
} from "@/lib/chatInput";

const INTER_ENTRY_DELAY_MS = 1_250;

interface VerificationRecord {
  slug: string;
  result: CallResult;
  mismatch?: string;
}

async function main() {
  const entries = loadModels();
  const results: VerificationRecord[] = [];
  // Run the live checks one at a time. Many requests at once can reach the
  // rate limits of the public endpoints. The run then fails for a reason that
  // is not in an entry.
  for (const [index, entry] of entries.entries()) {
    if (index > 0) {
      await new Promise((resolve) => setTimeout(resolve, INTER_ENTRY_DELAY_MS));
    }
    const primary = await performCall(entry);
    results.push({ slug: entry.slug, result: primary });

    const original = prepareOriginal(entry);
    if (original) {
      await new Promise((resolve) => setTimeout(resolve, INTER_ENTRY_DELAY_MS));
      results.push({ slug: `${entry.slug} (original)`, result: await performCall(original) });
    }

    // Submission zero is the registered call, checked above.
    if (entry.danku) {
      for (const { id } of entry.danku.submissions.slice(1)) {
        await new Promise((resolve) => setTimeout(resolve, INTER_ENTRY_DELAY_MS));
        results.push({
          slug: `${entry.slug} #${id}`,
          result: await performCall(prepareSubmission(entry, entry.danku, id)),
        });
      }
    }

    // A perceptron preview can name a second, playable call. Check that the
    // servers agree on it and that it is an HTML page. Its size can change.
    if (entry.preview?.kind === "perceptron" && entry.preview.play) {
      await new Promise((resolve) => setTimeout(resolve, INTER_ENTRY_DELAY_MS));
      results.push({
        slug: `${entry.slug} (play)`,
        result: await performCall({
          slug: entry.slug,
          address: entry.address,
          call: {
            calldata: entry.preview.play.calldata,
            note: "",
          },
          preview: { kind: "html-page" },
        }),
      });
    }

    // A chat input's TOKEN mode reads the example token's stored exchange.
    // Check that the servers agree on it, that its message and seed encode to
    // the registered calldata, and that the replayed reply matches.
    if (isChatTarget(entry)) {
      await new Promise((resolve) => setTimeout(resolve, INTER_ENTRY_DELAY_MS));
      const read = await performCall(prepareTokenRead(entry, entry.call.input.example));
      let mismatch: string | undefined;
      if (read.status === "returned") {
        const exchange = read.decoded;
        if (exchange?.kind !== "chat" || prepareTokenReplay(entry, exchange).call.calldata !== entry.call.calldata.toLowerCase()) {
          mismatch = "the token's stored message and seed do not encode to the registered calldata.";
        } else if (primary.status === "returned") {
          const answer = primary.decoded;
          if (answer?.kind !== "chat" || answer.reply !== exchange.reply) {
            mismatch = "replaying the token's message and seed did not match its stored reply.";
          }
        }
      }
      results.push({
        slug: `${entry.slug} (token ${entry.call.input.example})`,
        result: read,
        mismatch,
      });
    }
  }

  let failures = 0;
  for (const { slug, result, mismatch } of results) {
    const described = describeResult(result);
    if (described.ok && !mismatch) {
      console.log(`✓ ${slug}: ${described.message}`);
      for (const detail of described.details ?? []) {
        console.log(`  ${detail}`);
      }
      continue;
    }

    failures += 1;
    console.error(`✗ ${slug}: ${mismatch ?? described.message}`);
    for (const detail of described.details ?? []) {
      console.error(`  ${detail}`);
    }
  }

  if (failures > 0) {
    console.error(`\nThe live check failed for ${failures} of ${results.length} calls.`);
    process.exitCode = 1;
  } else {
    console.log(`\nAll ${results.length} calls passed the live check.`);
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
