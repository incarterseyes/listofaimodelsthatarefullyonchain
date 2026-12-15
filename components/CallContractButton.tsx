"use client";

import { useRef, useState } from "react";
import type { CallResult } from "@/lib/ethCall";
import { actionLabel, runError } from "@/lib/runMessages";
import { prepareCall, prepareOriginal } from "@/lib/callInput";
import { inspectChatEvmPrompt } from "@/lib/chatevmTokenizer";
import {
  isChatTarget,
  parseTokenId,
  prepareChatPrompt,
  prepareTokenRead,
  prepareTokenReplay,
  randomSeed,
} from "@/lib/chatInput";
import type { CallTarget, PreparedCallTarget } from "@/lib/types";
import { OutputPreview } from "./OutputPreview";
import { trackRun } from "./RegistryAnalytics";

type ChatMode = "token" | "chat";

type RunDetails = {
  original?: CallResult;
  match?: { ok: boolean; text: string };
};

type UiState =
  | { phase: "idle" }
  | { phase: "running"; status: string }
  | ({ phase: "done"; result: CallResult } & RunDetails);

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
  const inputRef = useRef<HTMLInputElement>(null);

  const outputId = `${target.slug}-call-output`;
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
    // A comparison or chat replay can make two calls. Count the action once.
    function finish(result: CallResult, extra?: RunDetails) {
      setState({ phase: "done", result, ...extra });
      trackRun(target.slug, result.status);
    }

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
      setState({ phase: "running", status: chatTarget ? "Waiting for a reply…" : "Loading…" });
      const result = await runEthCall(prepared);
      const original = prepareOriginal(prepared);
      if (result.status === "returned" && original) {
        setState({ phase: "running", status: "Reading the original portrait…" });
        finish(result, { original: await runEthCall(original) });
      } else {
        finish(result);
      }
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
    setState({ phase: "running", status: `Reading token ${tokenLabel}…` });
    const read = await runEthCall(readTarget);
    if (read.status !== "returned") {
      finish(read);
      return;
    }
    const stored = read.decoded;
    if (stored?.kind !== "chat") {
      finish({ ...read, status: "invalid-output", expectedShape: "chat-exchange" });
      return;
    }

    setState({ phase: "running", status: "Replaying the message…" });
    const result = await runEthCall(prepareTokenReplay(chatTarget, stored));
    let match: { ok: boolean; text: string } | undefined;
    if (result.status === "returned" && result.decoded?.kind === "chat") {
      match = result.decoded.reply === stored.reply
        ? { ok: true, text: `This matches the reply saved on token ${tokenLabel}.` }
        : { ok: false, text: `Token ${tokenLabel} originally replied “${stored.reply}”.` };
    }
    finish(result, { match });
  }

  const result = state.phase === "done" ? state.result : null;
  const original = state.phase === "done" ? state.original : null;
  const inputMode =
    (chatTarget && mode === "token") ||
    (target.call.input?.kind === "uint" && !target.call.input.allowHex)
      ? "numeric"
      : "text";

  const submitLabel = busy
    ? "LOADING…"
    : !chatTarget
      ? actionLabel(target.preview?.kind)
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
        {state.phase === "running" && <p className="call-status call-status-pending">{state.status}</p>}
        {result && (result.status === "returned"
          ? <span className="sr-only">Result ready.</span>
          : <p className="call-status call-status-failed">{runError(result)}</p>)}
        {original && original.status !== "returned" && (
          <p className="call-status call-status-failed">Original portrait unavailable. {runError(original)}</p>
        )}
        {state.phase === "done" && state.match && (
          <p className={state.match.ok ? "call-status call-status-passed" : "call-status call-status-failed"}>
            {state.match.text}
          </p>
        )}
      </div>

      {result?.status === "returned" && (
        result.decoded && target.preview ? (
          <OutputPreview
            spec={target.preview}
            decoded={result.decoded}
            original={original?.status === "returned" && original.decoded?.kind === "image" ? original.decoded : undefined}
            slug={target.slug}
            address={target.address}
          />
        ) : (
          <details className="raw-result">
            <summary>View result</summary>
            <code>{result.bytes}</code>
          </details>
        )
      )}
    </form>
  );
}
