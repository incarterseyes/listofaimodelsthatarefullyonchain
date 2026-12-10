"use client";

import { useRef, useState } from "react";
import type { CallResult } from "@/lib/ethCall";
import { prepareCall } from "@/lib/callInput";
import { isChatTarget } from "@/lib/chatInput";
import type { CallTarget } from "@/lib/types";
import { CallDetails, summarizeResult } from "./CallDetails";
import { ChatCallForm } from "./ChatCallForm";

type UiState =
  | { phase: "idle" }
  | { phase: "calling" }
  | { phase: "done"; result: CallResult };

export function CallContractButton({ target }: { target: CallTarget }) {
  if (isChatTarget(target)) return <ChatCallForm target={target} />;
  return <StandardCallForm target={target} />;
}

function StandardCallForm({ target }: { target: CallTarget }) {
  const [state, setState] = useState<UiState>({ phase: "idle" });
  const [inputValue, setInputValue] = useState(
    target.call.input?.example ?? "",
  );
  const [inputError, setInputError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const input = target.call.input;
  const outputId = `${target.slug}-call-output`;
  const inputId = `${target.slug}-input`;

  function updateInput(value: string) {
    setInputValue(value);
    setInputError(null);
    setState({ phase: "idle" });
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

  const summary = state.phase === "done" ? summarizeResult(state.result) : null;
  const statusClassName = summary?.className ?? "call-status call-status-pending";
  const statusMessage =
    state.phase === "calling" ? "asking public Ethereum servers…" : summary?.message ?? null;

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

      <CallDetails
        key={state.phase === "done" ? "done" : "idle"}
        raw={summary?.raw ?? null}
        observations={summary?.observations ?? null}
        preview={target.preview}
        slug={target.slug}
        address={target.address}
        outputId={outputId}
      />
    </form>
  );
}
