"use client";

import { useEffect, useMemo, useRef } from "react";
import { decodePreview, type DecodedPreview } from "@/lib/preview";
import type { OutputPreview as OutputPreviewSpec } from "@/lib/types";
import { SimpleTable } from "./SimpleTable";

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
    const image = context.createImageData(decoded.width, decoded.height);
    for (let i = 0; i < decoded.pixels.length; i += 1) {
      const gray = decoded.pixels[i];
      image.data[i * 4] = gray;
      image.data[i * 4 + 1] = gray;
      image.data[i * 4 + 2] = gray;
      image.data[i * 4 + 3] = 255;
    }
    context.putImageData(image, 0, 0);
  }, [decoded]);

  return (
    <canvas
      ref={canvasRef}
      className="preview-canvas"
      width={decoded.width}
      height={decoded.height}
      role="img"
      aria-label={`Decoded ${decoded.width} by ${decoded.height} grayscale image returned by the contract`}
    />
  );
}

export function OutputPreview({
  spec,
  bytes,
}: {
  spec: OutputPreviewSpec;
  bytes: string;
}) {
  const decoded = useMemo(() => decodePreview(spec, bytes), [spec, bytes]);

  if (!decoded) {
    return (
      <div className="output-preview">
        <p className="preview-note">
          The site cannot show a preview. The returned bytes do not match the
          output format that this entry expects.
        </p>
      </div>
    );
  }

  const isPixelatedBitmap =
    decoded.kind === "figure" && BITMAP_DATA_URI.test(decoded.src);

  return (
    <div className="output-preview">
      <p className="section-kicker preview-heading">
        DECODED OUTPUT · {decoded.heading}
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
            alt={`Decoded onchain output${decoded.caption ? `: ${decoded.caption}` : ""}`}
          />
          {decoded.caption && (
            <p className="preview-caption">{decoded.caption}</p>
          )}
        </>
      ) : (
        <SimpleTable
          caption={`Decoded output: ${decoded.heading}`}
          header={decoded.header}
          rows={decoded.rows}
          firstColumnHeader
        />
      )}
      {spec.note && <p className="preview-note">{spec.note}</p>}
    </div>
  );
}
