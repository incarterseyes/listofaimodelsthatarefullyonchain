"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export function SimpleTable({
  caption,
  header,
  rows,
  firstColumnHeader = false,
  wrap = false,
}: {
  caption: string;
  header?: string[];
  rows: ReactNode[][];
  firstColumnHeader?: boolean;
  wrap?: boolean;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const checkOverflow = () => {
      const next = el.scrollWidth > el.clientWidth + 1;
      setOverflows((prev) => (prev === next ? prev : next));
    };

    const frameId = window.requestAnimationFrame(checkOverflow);

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", checkOverflow);
      return () => {
        window.cancelAnimationFrame(frameId);
        window.removeEventListener("resize", checkOverflow);
      };
    }

    const observer = new ResizeObserver(checkOverflow);
    observer.observe(el);
    const table = el.firstElementChild;
    if (table) observer.observe(table);

    return () => {
      window.cancelAnimationFrame(frameId);
      observer.disconnect();
    };
  }, []);

  return (
    <div
      ref={scrollRef}
      className={overflows ? "table-scroll is-overflowing" : "table-scroll"}
      role={overflows ? "region" : undefined}
      aria-label={
        overflows
          ? `${caption}. Scroll sideways to see more columns.`
          : undefined
      }
      tabIndex={overflows ? 0 : undefined}
    >
      <table className={wrap ? "simple wrap" : "simple"}>
        <caption className="sr-only">{caption}</caption>
        {header && (
          <thead>
            <tr>
              {header.map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) =>
                firstColumnHeader && j === 0 ? (
                  <th key={j} scope="row">
                    {cell}
                  </th>
                ) : (
                  <td key={j}>{cell}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
