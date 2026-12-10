"use client";

import { useState } from "react";
import { describeResult, type CallResult } from "@/lib/ethCall";
import type { OutputPreview as OutputPreviewSpec } from "@/lib/types";
import { OutputPreview } from "./OutputPreview";

const TRUNCATE_AT = 202; // "0x" + 200 hex characters

type ReturnedOrInvalid = Extract<CallResult, { status: "returned" | "invalid-output" }>;

// The visitor-facing status of a finished call: the message, its style, the
// per-server details, and the bytes to show (if any).
export function summarizeResult(result: CallResult): {
  className: string;
  message: string;
  observations: string[] | null;
  raw: ReturnedOrInvalid | null;
} {
  const described = describeResult(result);
  let className = "call-status call-status-failed";
  if (described.ok) className = "call-status call-status-passed";
  else if (result.status === "unconfirmed") className = "call-status call-status-warn";
  return {
    className,
    message: described.message,
    observations: described.details ?? null,
    raw: result.status === "returned" || result.status === "invalid-output" ? result : null,
  };
}

// Everything after the status line: the decoded preview, the returned bytes,
// and the per-server details.
export function CallDetails({
  raw,
  observations,
  preview,
  slug,
  address,
  outputId,
}: {
  raw: ReturnedOrInvalid | null;
  observations: string[] | null;
  preview?: OutputPreviewSpec;
  slug: string;
  address: `0x${string}`;
  outputId: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const bytesId = `${outputId}-bytes`;
  return (
    <>
      {raw?.status === "returned" && preview && (
        <OutputPreview spec={preview} bytes={raw.bytes} slug={slug} address={address} />
      )}

      {raw &&
        (() => {
          const isLong = raw.bytes.length > TRUNCATE_AT;
          const visibleBytes =
            expanded || !isLong ? raw.bytes : `${raw.bytes.slice(0, TRUNCATE_AT)}…`;
          const hiddenBytes = Math.max(0, (raw.bytes.length - TRUNCATE_AT) / 2);

          return (
            <p className={raw.status === "returned" ? "raw-bytes-line is-returned" : "raw-bytes-line"}>
              <span className="sr-only">Returned bytes: </span>
              <span id={bytesId}>{visibleBytes}</span>
              {isLong && (
                <>
                  {" "}
                  <button
                    className="raw-bytes-toggle"
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={bytesId}
                    aria-label={
                      expanded ? "Collapse returned bytes" : `Show all ${raw.byteLength} returned bytes`
                    }
                    onClick={() => setExpanded((current) => !current)}
                  >
                    [{expanded ? "collapse" : `+${hiddenBytes} bytes`}]
                  </button>
                </>
              )}
            </p>
          );
        })()}

      {observations && (
        <ul className="rpc-observations">
          {observations.map((observation, index) => (
            <li key={`${index}-${observation}`}>{observation}</li>
          ))}
        </ul>
      )}
    </>
  );
}
