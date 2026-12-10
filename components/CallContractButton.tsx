"use client";

import { useRef, useState } from "react";
import { describeResult, type CallResult } from "@/lib/ethCall";
import { prepareCall } from "@/lib/callInput";
import { inspectChatEvmPrompt } from "@/lib/chatevmTokenizer";
import {
  decodeReplayAnswer,
  decodeTokenRead,
  isChatTarget,
  parseTokenId,
  prepareChatPrompt,
  prepareTokenRead,
  prepareTokenReplay,
  randomSeed,
} from "@/lib/chatInput";
import type { CallTarget, PreparedCallTarget } from "@/lib/types";
import { OutputPreview } from "./OutputPreview";

const TRUNCATE_AT = 202; // "0x" + 200 hex characters

type ChatMode = "token" | "chat";

type UiState =
  | { phase: "idle" }
  | { phase: "running"; status: string }
  | {
      phase: "done";
      result: CallResult;
      showPreview: boolean;
      statusPrefix?: string;
      match?: { ok: boolean; text: string };
    };

async function runEthCall(prepared: PreparedCallTarget): Promise<CallResult> {
  try {
    const { performCall } = await import("@/lib/ethCall");
    return await performCall(prepared);
  } catch (error) {
    return {
      status: "unreachable",
      message: error instanceof Error ? error.message : String(error),
    };
  }
}

export function CallContractButton({ target }: { target: CallTarget }) {
  const chatTarget = isChatTarget(target) ? target : null;
  const [mode, setMode] = useState<ChatMode>("token");
  const [values, setValues] = useState({
    main: target.call.input?.example ?? "",
    chat: chatTarget?.call.input.chat.example ?? "",
  });
  const [inputError, setInputError] = useState<string | null>(null);
  const [state, setState] = useState<UiState>({ phase: "idle" });
  const [expanded, setExpanded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const outputId = `${target.slug}-call-output`;
  const bytesId = `${outputId}-bytes`;
  const inputId = `${target.slug}-input`;
  const busy = state.phase === "running";

  const activeKey = chatTarget && mode === "chat" ? "chat" : "main";
  const activeValue = values[activeKey];
  const activeInput = chatTarget && mode === "chat" ? chatTarget.call.input.chat : target.call.input;
  const promptCheck =
    chatTarget && mode === "chat" && chatTarget.call.input.chat.tokenizer === "chatevm"
      ? inspectChatEvmPrompt(activeValue, chatTarget.call.input.chat.maxBytes)
      : null;

  function reset() {
    setInputError(null);
    setState({ phase: "idle" });
    setExpanded(false);
  }

  function updateValue(next: string) {
    setValues((current) => ({ ...current, [activeKey]: next }));
    reset();
  }

  function switchMode(next: ChatMode) {
    if (next === mode || busy) return;
    setMode(next);
    reset();
  }

  async function run() {
    setExpanded(false);
    const failInput = (error: unknown) => {
      setInputError(error instanceof Error ? error.message : String(error));
      inputRef.current?.focus();
    };

    if (!chatTarget || mode === "chat") {
      let prepared: PreparedCallTarget;
      try {
        prepared = chatTarget
          ? prepareChatPrompt(chatTarget, activeValue, randomSeed())
          : prepareCall(target, activeValue);
      } catch (error) {
        return failInput(error);
      }
      setInputError(null);
      setState({
        phase: "running",
        status: chatTarget
          ? "asking the model on public Ethereum servers…"
          : "asking public Ethereum servers…",
      });
      setState({ phase: "done", result: await runEthCall(prepared), showPreview: true });
      return;
    }

    let tokenLabel: string;
    let readTarget: PreparedCallTarget;
    try {
      tokenLabel = parseTokenId(chatTarget, activeValue).toString();
      readTarget = prepareTokenRead(chatTarget, tokenLabel);
    } catch (error) {
      return failInput(error);
    }

    setInputError(null);
    setState({ phase: "running", status: `reading token ${tokenLabel}'s stored message and seed…` });
    const read = await runEthCall(readTarget);
    if (read.status !== "returned") {
      setState({ phase: "done", result: read, showPreview: false, statusPrefix: `Could not read token ${tokenLabel}. ` });
      return;
    }
    const stored = decodeTokenRead(read.bytes);
    if (!stored) {
      setState({
        phase: "done",
        result: { ...read, status: "invalid-output", expectedShape: "chat-exchange" },
        showPreview: false,
        statusPrefix: `Could not read token ${tokenLabel}. `,
      });
      return;
    }

    setState({ phase: "running", status: "running the model again on public Ethereum servers…" });
    const result = await runEthCall(prepareTokenReplay(chatTarget, stored));
    let match: { ok: boolean; text: string } | undefined;
    if (result.status === "returned") {
      const answer = decodeReplayAnswer(result.bytes);
      if (answer) {
        match = answer.reply === stored.reply
          ? { ok: true, text: `MATCH: running the model again gives exactly the reply token ${tokenLabel} stores.` }
          : { ok: false, text: `NO MATCH: token ${tokenLabel} stores "${stored.reply}", but the model replied "${answer.reply}".` };
      }
    }
    setState({ phase: "done", result, showPreview: true, match });
  }

  let statusClassName = "call-status call-status-pending";
  let statusMessage: string | null = null;
  let observations: string[] | null = null;
  let rawResult: Extract<CallResult, { status: "returned" | "invalid-output" }> | null = null;

  if (state.phase === "running") {
    statusMessage = state.status;
  } else if (state.phase === "done") {
    const described = describeResult(state.result);
    statusMessage = `${state.statusPrefix ?? ""}${described.message}`;
    observations = described.details ?? null;
    if (described.ok) statusClassName = "call-status call-status-passed";
    else if (state.result.status === "unconfirmed") statusClassName = "call-status call-status-warn";
    else statusClassName = "call-status call-status-failed";
    if (state.result.status === "returned" || state.result.status === "invalid-output") {
      rawResult = state.result;
    }
  }

  const inputMode =
    (chatTarget && mode === "token") ||
    (target.call.input?.kind === "uint" && !target.call.input.allowHex)
      ? "numeric"
      : "text";

  const submitLabel = busy
    ? "CHECKING…"
    : !chatTarget
      ? "RUN CHECK"
      : mode === "token"
        ? "REPLAY TOKEN"
        : "ASK THE MODEL";

  const meterLiveError =
    !inputError && promptCheck && promptCheck.reason && promptCheck.reason !== "empty"
      ? promptCheck.error
      : null;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void run();
      }}
      noValidate
    >
      <p className="call-note">{target.call.note}</p>

      {chatTarget && (
        <div className="mode-toggle" role="group" aria-label="What to ask the model">
          {(["token", "chat"] as const).map((option) => (
            <button
              key={option}
              type="button"
              className={option === mode ? "mode-option is-active" : "mode-option"}
              aria-pressed={option === mode}
              disabled={busy}
              onClick={() => switchMode(option)}
            >
              {option === "token" ? "REPLAY A TOKEN" : "CHAT WITH THE MODEL"}
            </button>
          ))}
        </div>
      )}

      {activeInput && (
        <div className="call-input">
          <label htmlFor={inputId}>{activeInput.label}</label>
          <input
            ref={inputRef}
            id={inputId}
            name="model-input"
            type="text"
            inputMode={inputMode}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            value={activeValue}
            placeholder={`Example: ${activeInput.example}`}
            disabled={busy}
            aria-describedby={`${inputId}-hint${inputError ? ` ${inputId}-error` : ""}`}
            aria-invalid={Boolean(inputError || meterLiveError)}
            onChange={(event) => updateValue(event.target.value)}
          />

          {promptCheck && (
            <div className="token-meter">
              <p className="token-meter-stats">
                <span
                  className={
                    promptCheck.tokens.length > promptCheck.maxTokens || promptCheck.reason === "word"
                      ? "is-over"
                      : promptCheck.tokens.length >= promptCheck.maxTokens - 1
                        ? "is-near"
                        : undefined
                  }
                >
                  {promptCheck.tokens.length}/{promptCheck.maxTokens} tokens
                </span>
                <span aria-hidden="true"> · </span>
                <span className={promptCheck.bytes > promptCheck.maxBytes ? "is-over" : undefined}>
                  {promptCheck.bytes}/{promptCheck.maxBytes} bytes
                </span>
                {activeValue.trim() && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className={promptCheck.ok ? "is-ok" : "is-over"}>
                      {promptCheck.ok ? "fits window" : "will revert"}
                    </span>
                  </>
                )}
              </p>

              {promptCheck.tokens.length > 0 && (
                <p className="token-chips" aria-label="How your message is split into tokens">
                  {promptCheck.tokens.map((piece, index) => (
                    <span
                      key={`${index}-${piece}`}
                      className={index >= promptCheck.maxTokens ? "token-chip is-over" : "token-chip"}
                    >
                      {piece.replace(/ /g, "·")}
                    </span>
                  ))}
                </p>
              )}

              {meterLiveError ? (
                <p className="token-meter-note is-over">{meterLiveError}</p>
              ) : promptCheck.note ? (
                <p className="token-meter-note">{promptCheck.note}</p>
              ) : null}
            </div>
          )}

          <p className="input-hint" id={`${inputId}-hint`}>
            {activeInput.hint}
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
          disabled={busy}
          aria-controls={outputId}
        >
          <span aria-hidden="true">↵</span>
          <span>{submitLabel}</span>
        </button>
        {activeInput && (
          <button
            className="action-secondary"
            type="button"
            disabled={busy}
            onClick={() => {
              updateValue(activeInput.example);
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
        aria-busy={busy}
      >
        {statusMessage && <p className={statusClassName}>{statusMessage}</p>}
        {state.phase === "done" && state.match && (
          <p className={state.match.ok ? "call-status call-status-passed" : "call-status call-status-failed"}>
            {state.match.text}
          </p>
        )}
      </div>

      {state.phase === "done" && state.showPreview && rawResult?.status === "returned" && target.preview && (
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
