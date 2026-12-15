import type { ReactNode } from "react";
import type { ModelEntry } from "@/lib/types";
import { DanKuRunner } from "./DanKuRunner";
import { SimpleTable } from "./SimpleTable";
import { CallContractButton } from "./CallContractButton";

export function EntryAccordion({
  entry,
  index,
  related = [],
}: {
  entry: ModelEntry;
  index: number;
  related?: ModelEntry[];
}) {
  const year = entry.releaseDate.slice(0, 4);
  const { slug, address, call, preview } = entry;
  const target = { slug, address, call, preview };
  const meta: [string, ReactNode][] = [
    ...entry.facts,
    [
      "ADDRESS",
      <span key="address" className="mono-break">
        {entry.address}
      </span>,
    ],
    ["YEAR", year],
  ];

  return (
    <details className="accordion" id={entry.slug}>
      <summary className="accordion-summary">
        <span className="accordion-glyph" aria-hidden="true" />
        <span className="entry-index">{String(index).padStart(2, "0")}</span>
        <h2 className="entry-title">{entry.title}</h2>
        <span className="entry-author">{entry.author}</span>
        <time className="entry-year" dateTime={entry.releaseDate}>{year}</time>
      </summary>
      <div className="accordion-body">
        <div className="entry-panel">
          <SimpleTable
            caption={`${entry.title} facts`}
            rows={meta}
            firstColumnHeader
            wrap
          />
          <p className="entry-description">{entry.description}</p>
          <div className="entry-links" aria-label={`${entry.title} links`}>
            {entry.links.map((link) => (
              <a
                key={link.url}
                className="entry-link"
                href={link.url}
                data-destination={link.label}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>{link.label}</span>
                <span className="link-arrow" aria-hidden="true">
                  ↗
                </span>
              </a>
            ))}
            {related.map(model => (
              <a key={model.slug} href={`#${model.slug}`} className="entry-link">
                Try {model.title} <span aria-hidden="true">→</span>
              </a>
            ))}
          </div>
          <div className="model-run">
            {entry.danku ? (
              <DanKuRunner target={target} contest={entry.danku} />
            ) : (
              <CallContractButton target={target} />
            )}
          </div>
        </div>
      </div>
    </details>
  );
}
