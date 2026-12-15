"use client";

import { useState, type ReactNode } from "react";
import { prepareSubmission, type DanKuContest } from "@/lib/danku";
import type { CallTarget } from "@/lib/types";
import { CallContractButton } from "./CallContractButton";
import { SimpleTable } from "./SimpleTable";

function wallet(address: string) {
  return (
    <a className="mono-break" href={`https://evm.now/address/${address}`} target="_blank" rel="noopener noreferrer">
      {address}
    </a>
  );
}

export function DanKuRunner({ target, contest }: { target: CallTarget; contest: DanKuContest }) {
  const [index, setIndex] = useState(0);
  const { submissions, winner } = contest;
  const selected = submissions[index];
  const { layers, weights, biases, submitted, transaction, submitter, paymentAddress, evaluation } = selected;
  const id = `${target.slug}-submission`;
  const rows: [string, ReactNode][] = [
    ["ARCHITECTURE", layers.join(" → ")],
    ["WEIGHTS", weights.length],
    ["BIASES", `${biases.length} stored · ${layers.length - 1} used`],
    ["SUBMITTED", (
      <a key="tx" href={`https://evm.now/tx/${transaction}`} target="_blank" rel="noopener noreferrer">
        <time dateTime={submitted}>{submitted}</time> ↗
      </a>
    )],
    ["SUBMITTER", wallet(submitter)],
  ];
  if (paymentAddress) rows.push(["PAYOUT ADDRESS", wallet(paymentAddress)]);
  rows.push(["EVALUATION", evaluation ? (
    <a key="evaluation" href={`https://evm.now/tx/${evaluation.transaction}`} target="_blank" rel="noopener noreferrer">
      {evaluation.scoreBps / 100}% contract score ↗
    </a>
  ) : "Not evaluated onchain"]);

  return (
    <div className="danku">
      <div className="call-input">
        <label htmlFor={id}>Model submission</label>
        <div className="danku-picker">
          <select id={id} value={index} onChange={(event) => setIndex(Number(event.target.value))}>
            {submissions.map((item) => (
              <option key={item.id} value={item.id}>
                #{item.id} · {item.evaluation ? `${item.evaluation.scoreBps / 100}%` : "Not evaluated"}
                {item.id === winner && " · Winner"}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="action-secondary"
            aria-pressed={index === winner}
            onClick={() => setIndex(winner)}
          >
            WINNER #{winner}
          </button>
        </div>
      </div>
      <SimpleTable caption={`Submission #${index} details`} rows={rows} firstColumnHeader wrap />
      {evaluation && (
        <p className="input-hint">
          The contest score counts individual output values that matched the test labels.
        </p>
      )}
      <details className="danku-parameters">
        <summary>View weights and biases</summary>
        <p>Each layer after the inputs shares one bias across all its neurons. The contract ignores any extra biases.</p>
        <p><strong>Weights</strong><br />{weights.join(", ")}</p>
        <p><strong>Biases</strong><br />{biases.join(", ")}</p>
      </details>
      {/* Changing submissions discards the previous result, including any pending request. */}
      <CallContractButton key={index} target={prepareSubmission(target, contest, index)} />
    </div>
  );
}
