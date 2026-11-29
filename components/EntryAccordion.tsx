import type { ReactNode } from "react";
import type { ModelEntry } from "@/lib/types";
import { SimpleTable } from "./SimpleTable";
import { CallContractButton } from "./CallContractButton";

export function EntryAccordion({
  entry,
  index,
  defaultOpen = false,
}: {
  entry: ModelEntry;
  index: number;
  defaultOpen?: boolean;
}) {
  const meta: [string, ReactNode][] = [
    ...entry.facts,
    [
      "ADDRESS",
      <span key="address" className="mono-break">
        {entry.address}
      </span>,
    ],
    ["YEAR", String(entry.year)],
  ];

  return (
    <details className="accordion" id={entry.slug} open={defaultOpen}>
      <summary className="accordion-summary">
        <span className="accordion-glyph" aria-hidden="true" />
        <span className="entry-index">{String(index).padStart(2, "0")}</span>
        <h2 className="entry-title">{entry.title}</h2>
        <span className="entry-author">{entry.author}</span>
        <span className="entry-year">{entry.year}</span>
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
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>{link.label}</span>
                <span className="link-arrow" aria-hidden="true">
                  ↗
                </span>
              </a>
            ))}
          </div>
          <div className="live-check-section">
            <div className="live-check-header">
              <h3 className="section-kicker">LIVE CHECK</h3>
              <span className="live-check-meta">
                PUBLIC ETHEREUM SERVERS · MAINNET
              </span>
            </div>
            <CallContractButton
              target={{
                slug: entry.slug,
                address: entry.address,
                call: entry.call,
                preview: entry.preview,
              }}
            />
          </div>
        </div>
      </div>
    </details>
  );
}
