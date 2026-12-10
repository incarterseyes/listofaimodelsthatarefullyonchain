"use client";

import { useRef, useState } from "react";
import type { ChatExchange } from "@/lib/abiReturn";
import type { CallResult } from "@/lib/ethCall";
import {
  decodeTokenRead,
  prepareChatPrompt,
  prepareTokenRead,
  prepareTokenReplay,
  randomSeed,
  type ChatTarget,
} from "@/lib/chatInput";
import { decodePreview } from "@/lib/preview";
import { CallDetails, summarizeResult } from "./CallDetails";

type Mode = "token" | "chat";

type UiState =
  | { phase: "idle" }
  | { phase: "reading"; tokenId: string }
  | { phase: "calling"; mode: Mode }
  // `stage: "read"` means the token read itself failed; there is no replay.
  | { phase: "done"; stage: "read"; tokenId: string; result: CallResult }
  | { phase: "done"; stage: "replay"; mode: Mode; result: CallResult; tokenId?: string; stored?: ChatExchange };

async function call(prepared: Parameters<typeof import("@/lib/ethCall").performCall>[0]): Promise<CallResult> {
  try {
    const { performCall } = await import("@/lib/ethCall");
    return await performCall(prepared);
  } catch (error) {
    return { status: "unreachable", message: error instanceof Error ? error.message : String(error) };
  }
}

// TOKEN mode: read a token's stored exchange, replay it, and compare the
// replies. CHAT mode: replay the visitor's words with a random seed.
export function ChatCallForm({ target }: { target: ChatTarget }) {
  const input = target.call.input;
  const [mode, setMode] = useState<Mode>("token");
  const [values, setValues] = useState<Record<Mode, string>>({
    token: input.example,
    chat: input.chat.example,
  });
  const [inputError, setInputError] = useState<string | null>(null);
  const [state, setState] = useState<UiState>({ phase: "idle" });
  const inputRef = useRef<HTMLInputElement>(null);
  const outputId = `${target.slug}-call-output`;
  const inputId = `${target.slug}-input`;
  const details = mode === "token" ? input : input.chat;
  const busy = state.phase === "reading" || state.phase === "calling";

  function reset() {
    setInputError(null);
    setState({ phase: "idle" });
  }

  function switchMode(next: Mode) {
    if (next === mode || busy) return;
    setMode(next);
    reset();
  }

  async function run() {
    const value = values[mode];
    let first;
    try {
      first = mode === "token"
        ? prepareTokenRead(target, value)
        : prepareChatPrompt(target, value, randomSeed());
    } catch (error) {
      setInputError(error instanceof Error ? error.message : String(error));
      inputRef.current?.focus();
      return;
    }
    setInputError(null);

    if (mode === "chat") {
      setState({ phase: "calling", mode });
      setState({ phase: "done", stage: "replay", mode, result: await call(first) });
      return;
    }

    const tokenId = value.trim();
    setState({ phase: "reading", tokenId });
    const read = await call(first);
    const stored = read.status === "returned" ? decodeTokenRead(read.bytes) : null;
    if (!stored) {
      setState({ phase: "done", stage: "read", tokenId, result: read });
      return;
    }
    setState({ phase: "calling", mode });
    const result = await call(prepareTokenReplay(target, stored));
    setState({ phase: "done", stage: "replay", mode, result, tokenId, stored });
  }

  const summary = state.phase === "done" ? summarizeResult(state.result) : null;
  let statusMessage: string | null = null;
  if (state.phase === "reading") {
    statusMessage = `reading token ${state.tokenId}'s stored message and seed…`;
  } else if (state.phase === "calling") {
    statusMessage = state.mode === "token"
      ? "running the model again on public Ethereum servers…"
      : "asking the model on public Ethereum servers…";
  } else if (state.phase === "done" && summary) {
    statusMessage = state.stage === "read"
      ? `Could not read token ${state.tokenId}. ${summary.message}`
      : summary.message;
  }

  // In TOKEN mode, compare the replay with what the token stores.
  let match: { ok: boolean; text: string } | null = null;
  if (state.phase === "done" && state.stage === "replay" && state.stored && state.result.status === "returned") {
    const answer = decodePreview({ kind: "chat-answer" }, state.result.bytes);
    if (answer?.kind === "chat") {
      match = answer.reply === state.stored.reply
        ? { ok: true, text: `MATCH: running the model again gives exactly the reply token ${state.tokenId} stores.` }
        : { ok: false, text: `NO MATCH: token ${state.tokenId} stores "${state.stored.reply}", but the model replied "${answer.reply}".` };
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

      <div className="call-input">
        <label htmlFor={inputId}>{details.label}</label>
        <input
          ref={inputRef}
          id={inputId}
          name="model-input"
          type="text"
          inputMode={mode === "token" ? "numeric" : "text"}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={mode === "chat" ? input.maxBytes : undefined}
          value={values[mode]}
          placeholder={`Example: ${details.example}`}
          disabled={busy}
          aria-describedby={`${inputId}-hint${inputError ? ` ${inputId}-error` : ""}`}
          aria-invalid={Boolean(inputError)}
          onChange={(event) => {
            const next = event.target.value;
            setValues((current) => ({ ...current, [mode]: next }));
            reset();
          }}
        />
        <p className="input-hint" id={`${inputId}-hint`}>
          {details.hint}
        </p>
        {inputError && (
          <p className="input-error" id={`${inputId}-error`} role="alert">
            {inputError}
          </p>
        )}
      </div>

      <div className="call-actions">
        <button className="action-primary" type="submit" disabled={busy} aria-controls={outputId}>
          <span aria-hidden="true">↵</span>
          <span>{busy ? "CHECKING…" : mode === "token" ? "REPLAY TOKEN" : "ASK THE MODEL"}</span>
        </button>
        <button
          className="action-secondary"
          type="button"
          disabled={busy}
          onClick={() => {
            setValues((current) => ({ ...current, [mode]: details.example }));
            reset();
            inputRef.current?.focus();
          }}
        >
          USE EXAMPLE
        </button>
      </div>

      <div
        className="status-region"
        id={outputId}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        aria-busy={busy}
      >
        {statusMessage && (
          <p className={summary?.className ?? "call-status call-status-pending"}>{statusMessage}</p>
        )}
        {match && (
          <p className={match.ok ? "call-status call-status-passed" : "call-status call-status-failed"}>
            {match.text}
          </p>
        )}
      </div>

      <CallDetails
        key={state.phase === "done" ? "done" : "idle"}
        raw={summary?.raw ?? null}
        observations={summary?.observations ?? null}
        preview={state.phase === "done" && state.stage === "replay" ? target.preview : undefined}
        slug={target.slug}
        address={target.address}
        outputId={outputId}
      />
    </form>
  );
}
