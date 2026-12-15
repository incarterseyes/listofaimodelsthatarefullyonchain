"use client";

import { useEffect, useRef, useState } from "react";
import { imageRgba, type DecodedPreview } from "@/lib/preview";
import type { OutputPreview as OutputPreviewSpec } from "@/lib/types";
import type { CallResult } from "@/lib/ethCall";
import { runError } from "@/lib/runMessages";
import { SimpleTable } from "./SimpleTable";
import { trackRun } from "./RegistryAnalytics";

const BITMAP_DATA_URI = /^data:image\/(gif|bmp|png|webp);/i;

function ImagePreview({
  decoded,
}: {
  decoded: Extract<DecodedPreview, { kind: "image" }>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const context = canvasRef.current?.getContext("2d");
    if (!context) return;
    const image = new ImageData(imageRgba(decoded), decoded.width, decoded.height);
    context.putImageData(image, 0, 0);
  }, [decoded]);

  return (
    <canvas
      ref={canvasRef}
      className="preview-canvas"
      width={decoded.width}
      height={decoded.height}
      role="img"
      aria-label={`Decoded ${decoded.width} by ${decoded.height} ${decoded.channels === 3 ? "RGB" : "grayscale"} image returned by the contract`}
    />
  );
}

const CELL = 8;
const LABEL_WIDTH = 104;

function WeightsPreview({
  decoded,
}: {
  decoded: Extract<DecodedPreview, { kind: "weights" }>;
}) {
  const [hover, setHover] = useState<{ row: number; col: number } | null>(null);
  let maxAbs = 1;
  for (const weight of decoded.weights) maxAbs = Math.max(maxAbs, Math.abs(weight));
  const width = LABEL_WIDTH + decoded.cols * CELL;
  const height = decoded.rows * CELL;
  const cells = [];
  for (let row = 0; row < decoded.rows; row += 1) {
    for (let col = 0; col < decoded.cols; col += 1) {
      const weight = decoded.weights[row * decoded.cols + col];
      if (weight === 0) continue;
      cells.push(
        <rect
          key={`${row}-${col}`}
          x={LABEL_WIDTH + col * CELL}
          y={row * CELL}
          width={CELL - 1}
          height={CELL - 1}
          fill={weight > 0 ? "var(--accent)" : "var(--error)"}
          fillOpacity={0.2 + 0.8 * (Math.abs(weight) / maxAbs)}
        />,
      );
    }
  }
  const readout = hover
    ? `${decoded.rowLabels[hover.row]} ← ${decoded.colLabels[hover.col]}: ${decoded.weights[hover.row * decoded.cols + hover.col]}`
    : "Hover a cell to read one weight.";

  return (
    <>
      <svg
        className="preview-weights"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${decoded.rows} by ${decoded.cols} grid of signed perceptron weights. ${decoded.caption}`}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          const x = ((event.clientX - box.left) / box.width) * width - LABEL_WIDTH;
          const y = ((event.clientY - box.top) / box.height) * height;
          const col = Math.floor(x / CELL);
          const row = Math.floor(y / CELL);
          setHover(
            col >= 0 && col < decoded.cols && row >= 0 && row < decoded.rows
              ? { row, col }
              : null,
          );
        }}
      >
        <rect
          x={LABEL_WIDTH}
          y={0}
          width={decoded.cols * CELL}
          height={height}
          fill="var(--bg)"
        />
        {decoded.rowLabels.map((label, row) => (
          <text
            key={label}
            x={LABEL_WIDTH - 6}
            y={row * CELL + CELL - 1.5}
            textAnchor="end"
            className="preview-weights-label"
          >
            {label}
          </text>
        ))}
        {cells}
        {hover && (
          <rect
            x={LABEL_WIDTH + hover.col * CELL - 0.5}
            y={hover.row * CELL - 0.5}
            width={CELL}
            height={CELL}
            fill="none"
            stroke="var(--text)"
            strokeWidth={1}
          />
        )}
      </svg>
      <p className="preview-caption">{decoded.caption}</p>
      <p className="preview-note" aria-live="polite">{readout}</p>
    </>
  );
}

type PlayState =
  | { phase: "idle" }
  | { phase: "loading" }
  | { phase: "failed"; message: string }
  | { phase: "ready"; html: string };

function PlaySection({
  slug,
  address,
  play,
}: {
  slug: string;
  address: `0x${string}`;
  play: { calldata: `0x${string}`; intro: string[] };
}) {
  const [state, setState] = useState<PlayState>({ phase: "idle" });

  async function load() {
    setState({ phase: "loading" });
    let result: CallResult;
    try {
      const { performCall } = await import("@/lib/ethCall");
      result = await performCall({
        slug,
        address,
        call: { calldata: play.calldata, note: "" },
        preview: { kind: "html-page" },
      });
    } catch {
      trackRun(slug, "unreachable", "Play request");
      setState({ phase: "failed", message: "Couldn’t load the game. Please try again." });
      return;
    }
    if (result.status !== "returned") {
      trackRun(slug, result.status, "Play request");
      setState({ phase: "failed", message: runError(result) });
      return;
    }
    if (result.decoded?.kind !== "html") {
      trackRun(slug, "invalid-output", "Play request");
      setState({ phase: "failed", message: "Couldn’t read the game." });
      return;
    }
    setState({ phase: "ready", html: result.decoded.html });
    trackRun(slug, result.status, "Play request");
  }

  return (
    <div className="preview-play">
      {play.intro.map((line) => (
        <p key={line} className="preview-play-intro">
          {line}
        </p>
      ))}
      {state.phase !== "ready" && (
        <div className="call-actions">
          <button
            className="action-primary"
            type="button"
            disabled={state.phase === "loading"}
            onClick={() => void load()}
          >
            <span aria-hidden="true">▶</span>
            <span>{state.phase === "loading" ? "LOADING FROM ETHEREUM…" : "PLAY IN BROWSER"}</span>
          </button>
        </div>
      )}
      <div role="status" aria-live="polite">
        {state.phase === "failed" && (
          <p className="call-status call-status-failed">{state.message}</p>
        )}
        {state.phase === "ready" && (
          <span className="sr-only">Game ready.</span>
        )}
      </div>
      {state.phase === "ready" && (
        <HtmlPreview decoded={{ kind: "html", heading: "", html: state.html }} />
      )}
    </div>
  );
}

function HtmlPreview({
  decoded,
}: {
  decoded: Extract<DecodedPreview, { kind: "html" }>;
}) {
  return (
    // allow-scripts without allow-same-origin: the page runs with an opaque
    // origin and cannot read this site's storage or DOM.
    <iframe
      className="preview-frame"
      sandbox="allow-scripts"
      srcDoc={decoded.html}
      title="Onchain page, running in a sandboxed frame"
    />
  );
}

export function OutputPreview({
  spec,
  decoded,
  original,
  slug,
  address,
}: {
  spec: OutputPreviewSpec;
  decoded: DecodedPreview;
  original?: Extract<DecodedPreview, { kind: "image" }>;
  slug: string;
  address: `0x${string}`;
}) {
  if (original && decoded.kind === "image") {
    return (
      <div className="output-preview">
        <div className="portrait-comparison">
          {[original, decoded].map((image, index) => (
            <figure key={index}>
              <figcaption className="section-kicker preview-heading">
                {index === 0 ? "Original" : "Upscaled"} <span>{image.width}×{image.height}</span>
              </figcaption>
              <ImagePreview decoded={image} />
            </figure>
          ))}
        </div>
        {spec.note && <p className="preview-note">{spec.note}</p>}
      </div>
    );
  }
  const isPixelatedBitmap =
    decoded.kind === "figure" && BITMAP_DATA_URI.test(decoded.src);

  return (
    <div className="output-preview">
      <p className="section-kicker preview-heading">
        {decoded.heading}
      </p>
      {decoded.kind === "text" ? (
        decoded.text === "" ? (
          <p className="preview-note">This program part is empty.</p>
        ) : (
          <pre
            className="preview-text"
            tabIndex={0}
            aria-label="Onchain program part"
          >
            {decoded.text}
          </pre>
        )
      ) : decoded.kind === "image" ? (
        <ImagePreview decoded={decoded} />
      ) : decoded.kind === "weights" ? (
        <WeightsPreview decoded={decoded} />
      ) : decoded.kind === "html" ? (
        <HtmlPreview decoded={decoded} />
      ) : decoded.kind === "chat" ? (
        <>
          <pre className="preview-text" tabIndex={0} aria-label="Onchain chat exchange">
            <span className="preview-chat-prompt">&gt; </span>
            {decoded.read}
            {"\n"}
            <span className="preview-chat-reply">{decoded.reply}</span>
          </pre>
          <p className="preview-note preview-chat-seed">SEED {decoded.seed}</p>
        </>
      ) : decoded.kind === "figure" ? (
        <>
          {/* src is always a data: URI decoded from the returned bytes.
              Browsers do not run scripts inside <img> content. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className={
              isPixelatedBitmap
                ? "preview-image is-pixelated"
                : "preview-image"
            }
            src={decoded.src}
            alt={`Model output${decoded.caption ? `: ${decoded.caption}` : ""}`}
          />
          {decoded.caption && (
            <p className="preview-caption">{decoded.caption}</p>
          )}
        </>
      ) : (
        <SimpleTable
          caption={`Model output · ${decoded.heading}`}
          header={decoded.header}
          rows={decoded.rows}
          firstColumnHeader
        />
      )}
      {spec.note && <p className="preview-note">{spec.note}</p>}
      {spec.kind === "perceptron" && spec.play && (
        <PlaySection slug={slug} address={address} play={spec.play} />
      )}
    </div>
  );
}
