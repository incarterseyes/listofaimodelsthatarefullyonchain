"use client";

import { useRef, useState } from "react";
import { describeResult, type CallResult } from "@/lib/ethCall";
import { prepareCall } from "@/lib/callInput";
import type { CallTarget } from "@/lib/types";
import { OutputPreview } from "./OutputPreview";

const TRUNCATE_AT = 202; // "0x" + 200 hex characters

type UiState =
  | { phase: "idle" }
  | { phase: "calling" }
  | { phase: "done"; result: CallResult };

export function CallContractButton({ target }: { target: CallTarget }) {
  const [state, setState] = useState<UiState>({ phase: "idle" });
  const [expanded, setExpanded] = useState(false);
  const [inputValue, setInputValue] = useState(
    target.call.input?.example ?? "",
  );
  const [inputError, setInputError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const input = target.call.input;
  const outputId = `${target.slug}-call-output`;
  const bytesId = `${outputId}-bytes`;
  const inputId = `${target.slug}-input`;

  function updateInput(value: string) {
    setInputValue(value);
    setInputError(null);
    setState({ phase: "idle" });
    setExpanded(false);
  }

  async function run() {
    let prepared;
    try {
      prepared = prepareCall(target, inputValue);
    } catch (error) {
      setInputError(error instanceof Error ? error.message : String(error));
      inputRef.current?.focus();
      return;
    }
    setInputError(null);
    setState({ phase: "calling" });
    setExpanded(false);
    try {
      const { performCall } = await import("@/lib/ethCall");
      setState({ phase: "done", result: await performCall(prepared) });
    } catch (error) {
      setState({
        phase: "done",
        result: {
          status: "unreachable",
          message: error instanceof Error ? error.message : String(error),
        },
      });
    }
  }

  let statusClassName = "call-status call-status-pending";
  let statusMessage: string | null = null;
  let rawResult: Extract<
    CallResult,
    { status: "returned" | "invalid-output" }
  > | null = null;
  let observations: string[] | null = null;

  if (state.phase === "calling") {
    statusMessage = "asking public Ethereum servers…";
  } else if (state.phase === "done") {
    const result = state.result;
    const described = describeResult(result);
    statusMessage = described.message;
    observations = described.details ?? null;

    if (described.ok) {
      statusClassName = "call-status call-status-passed";
    } else if (result.status === "unconfirmed") {
      statusClassName = "call-status call-status-warn";
    } else {
      statusClassName = "call-status call-status-failed";
    }

    if (result.status === "returned" || result.status === "invalid-output") {
      rawResult = result;
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void run();
      }}
      noValidate
    >
      <p className="call-note">{target.call.note}</p>

      {input && (
        <div className="call-input">
          <label htmlFor={inputId}>{input.label}</label>
          <input
            ref={inputRef}
            id={inputId}
            name="model-input"
            type="text"
            inputMode={
              input.kind === "uint" && !input.allowHex ? "numeric" : "text"
            }
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            value={inputValue}
            placeholder={`Example: ${input.example}`}
            disabled={state.phase === "calling"}
            aria-describedby={`${inputId}-hint${inputError ? ` ${inputId}-error` : ""}`}
            aria-invalid={Boolean(inputError)}
            onChange={(event) => updateInput(event.target.value)}
          />
          <p className="input-hint" id={`${inputId}-hint`}>
            {input.hint}
          </p>
          {inputError && (
            <p className="input-error" id={`${inputId}-error`} role="alert">
              {inputError}
            </p>
          )}
        </div>
      )}

      <div className="call-actions">
        <button
          className="action-primary"
          type="submit"
          disabled={state.phase === "calling"}
          aria-controls={outputId}
        >
          <span aria-hidden="true">↵</span>
          <span>{state.phase === "calling" ? "CHECKING…" : "RUN CHECK"}</span>
        </button>
        {input && (
          <button
            className="action-secondary"
            type="button"
            disabled={state.phase === "calling"}
            onClick={() => {
              updateInput(input.example);
              inputRef.current?.focus();
            }}
          >
            USE EXAMPLE
          </button>
        )}
      </div>

      <div
        className="status-region"
        id={outputId}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        aria-busy={state.phase === "calling"}
      >
        {statusMessage && <p className={statusClassName}>{statusMessage}</p>}
      </div>

      {rawResult?.status === "returned" && target.preview && (
        <OutputPreview
          spec={target.preview}
          bytes={rawResult.bytes}
          slug={target.slug}
          address={target.address}
        />
      )}

      {rawResult &&
        (() => {
          const isLong = rawResult.bytes.length > TRUNCATE_AT;
          const visibleBytes =
            expanded || !isLong
              ? rawResult.bytes
              : `${rawResult.bytes.slice(0, TRUNCATE_AT)}…`;
          const hiddenBytes = Math.max(
            0,
            (rawResult.bytes.length - TRUNCATE_AT) / 2,
          );

          return (
            <p
              className={
                rawResult.status === "returned"
                  ? "raw-bytes-line is-returned"
                  : "raw-bytes-line"
              }
            >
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
                      expanded
                        ? "Collapse returned bytes"
                        : `Show all ${rawResult.byteLength} returned bytes`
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
    </form>
  );
}
