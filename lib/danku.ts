import { abiWord } from "./abiReturn";
import type { CallTarget } from "./types";

export interface DanKuSubmission {
  id: number;
  submitted: string;
  transaction: string;
  submitter: string;
  paymentAddress?: string;
  evaluation?: { transaction: string; scoreBps: number };
  layers: number[];
  weights: number[];
  biases: number[];
}

export interface DanKuContest {
  point: [number, number];
  winner: number;
  submissions: DanKuSubmission[];
}

// forward_pass2(uint256[],int256[],int256[],int256[],int256[],int256[])
// Recreate the empty activation buffers that the contract's forward_pass uses.
// The six offsets are relative to the first byte after the selector.
function forwardPass(point: number[], { layers, weights, biases }: DanKuSubmission): `0x${string}` {
  const hidden = layers.slice(1, -1).reduce((sum, width) => sum + width, 0);
  const arrays = [
    layers, point, Array<number>(hidden).fill(0), Array<number>(layers[layers.length - 1]).fill(0),
    weights, biases,
  ];
  let head = "";
  let body = "";
  for (const values of arrays) {
    head += abiWord(BigInt(32 * arrays.length + body.length / 2));
    body += abiWord(BigInt(values.length));
    for (const value of values) body += abiWord(BigInt.asUintN(256, BigInt(value)));
  }
  return `0x5e815320${head}${body}`;
}

export function prepareSubmission(target: CallTarget, contest: DanKuContest, id: number): CallTarget {
  const submission = contest.submissions[id];
  if (!submission || submission.id !== id) throw new Error("Unknown DanKu submission");
  let preview = target.preview;
  if (submission.layers.at(-1) === 1 && preview?.kind === "int-array") {
    const [zero, one] = preview.labels;
    preview = { kind: "int-array", labels: ["CLASS"], note: `0 means ${zero} and 1 means ${one}.` };
  }
  return {
    slug: target.slug,
    chain: target.chain,
    address: target.address,
    call: { calldata: forwardPass(contest.point, submission), note: target.call.note },
    preview,
  };
}

export function validateContest(target: CallTarget, contest: DanKuContest): string[] {
  const problems: string[] = [];
  if (target.call.input || target.preview?.kind !== "int-array" || target.preview.labels.length !== 2) {
    problems.push("DanKu requires two class labels and a fixed test point");
  }
  const transactions = new Set<string>();
  const winner = contest.submissions[contest.winner]?.evaluation;
  if (!winner) problems.push("the DanKu winner must have an evaluation");
  for (const [index, submission] of contest.submissions.entries()) {
    const { id, transaction, layers, weights, biases, evaluation } = submission;
    if (id !== index || transactions.has(transaction)) {
      problems.push(`invalid submission order or duplicate transaction at #${index}`);
    }
    transactions.add(transaction);
    const count = layers.slice(1).reduce((sum, width, i) => sum + width * layers[i], 0);
    if (layers[0] !== 2 || layers[layers.length - 1] > 2 || weights.length !== count) {
      problems.push(`invalid architecture or weight count at #${index}`);
    }
    // Both deployments index biases by layer, even when more were supplied.
    if (biases.length < layers.length - 1) problems.push(`missing layer bias at #${index}`);
    if (evaluation && winner && evaluation.scoreBps > winner.scoreBps) problems.push(`#${index} outscores the recorded winner`);
  }
  if (contest.submissions[0].layers.at(-1) !== 2) problems.push("the default DanKu submission must have two outputs");
  if (!problems.length && forwardPass(contest.point, contest.submissions[0]) !== target.call.calldata) {
    problems.push("DanKu example must replay submission #0");
  }
  return problems;
}
