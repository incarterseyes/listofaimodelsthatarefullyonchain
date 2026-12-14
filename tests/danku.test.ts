import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EntryAccordion } from "@/components/EntryAccordion";
import { abiWord } from "@/lib/abiReturn";
import { prepareSubmission } from "@/lib/danku";
import { loadModels, parseModelEntry } from "@/lib/models";
import { decodePreview } from "@/lib/preview";

const entries = loadModels().filter(entry => entry.danku);
for (const entry of entries) {
  const contest = entry.danku!;
  const { submissions, winner } = contest;

  test(`${entry.slug} lists every submission and starts with #0`, () => {
    const markup = renderToStaticMarkup(createElement(EntryAccordion, { entry, index: 1 }));
    assert.equal(markup.match(/<option /g)?.length, submissions.length);
    assert.match(markup, /<option value="0" selected=""/);
    assert.ok(markup.includes(submissions[0].submitter));
    assert.ok(markup.includes(`WINNER #${winner}`));
    assert.equal(markup.match(/ · Winner/g)?.length, 1);
    assert.equal(prepareSubmission(entry, contest, 0).call.calldata, entry.call.calldata);
    assert.throws(() => prepareSubmission(entry, contest, submissions.length), /Unknown/);
  });

  test(`${entry.slug} replays the original signed weights and matching output size`, () => {
    for (const submission of submissions) {
      const { call, preview } = prepareSubmission(entry, contest, submission.id);
      assert.equal(call.calldata.slice(0, 10), "0x5e815320");
      const words = call.calldata.slice(10).match(/.{64}/g)!.map(word => BigInt("0x" + word));
      const arrays = words.slice(0, 6).map(offset => {
        const start = Number(offset / 32n);
        return words.slice(start + 1, start + 1 + Number(words[start]))
          .map(value => Number(BigInt.asIntN(256, value)));
      });
      const hidden = submission.layers.slice(1, -1).reduce((sum, width) => sum + width, 0);
      const outputs = submission.layers.at(-1)!;
      assert.deepEqual(arrays, [
        submission.layers, contest.point, Array(hidden).fill(0), Array(outputs).fill(0),
        submission.weights, submission.biases,
      ]);
      assert.ok(preview?.kind === "int-array");
      assert.equal(preview.labels.length, outputs);
    }
  });

  test(`${entry.slug} rejects incomplete or inconsistent submission records`, () => {
    const parse = () => parseModelEntry(changed, `${entry.slug}.json`);
    let changed = structuredClone(entry);
    changed.danku!.submissions[1].id = 0;
    assert.throws(parse, /submission order/);
    changed = structuredClone(entry);
    changed.danku!.submissions[1].weights.pop();
    assert.throws(parse, /weight count/);
    changed = structuredClone(entry);
    changed.danku!.submissions[0].biases[0]++;
    assert.throws(parse, /submission #0/);
    changed = structuredClone(entry);
    delete changed.danku!.submissions[winner].evaluation;
    assert.throws(parse, /winner must have an evaluation/);
    changed = structuredClone(entry);
    changed.danku!.submissions[1].weights[0] = Number.MAX_SAFE_INTEGER + 1;
    assert.throws(parse, /schema validation/);
  });
}

test("integer array results hide ABI headers and preserve ties and signed values", () => {
  const format = { kind: "int-array" as const, labels: ["A", "B"] };
  const encode = (...values: bigint[]) => "0x" + values.map(n => abiWord(BigInt.asUintN(256, n))).join("");
  for (const value of [0n, -1n]) {
    const result = decodePreview(format, encode(32n, 2n, value, value));
    assert.ok(result?.kind === "rows");
    assert.deepEqual(result.rows, [["A", String(value)], ["B", String(value)]]);
  }
  assert.equal(decodePreview(format, encode(0n, 2n, 1n, 0n)), null);
  assert.equal(decodePreview(format, encode(32n, 1n, 1n, 0n)), null);
  assert.equal(decodePreview(format, encode(32n, 2n, 1n)), null);
});
