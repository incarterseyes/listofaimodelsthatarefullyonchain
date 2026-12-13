"use client";

import { useEffect } from "react";
import { track } from "@vercel/analytics";
import { Analytics } from "@vercel/analytics/next";
import type { CallResult } from "@/lib/ethCall";

const enabled = process.env.NEXT_PUBLIC_VERCEL_ENV === "production";

export function trackRun(
  model: string,
  status: CallResult["status"],
  action: "Model run" | "Play request" = "Model run",
) {
  if (enabled) track(action, { model, status });
}

function trackClick(event: MouseEvent) {
  if (event.defaultPrevented || !(event.target instanceof Element)) return;
  if (event.type === "auxclick" && event.button !== 1) return;

  const link = event.target.closest<HTMLAnchorElement>("a[data-destination]");
  if (link?.dataset.destination) {
    const model = link.closest("details.accordion")?.id;
    track("Outbound click", {
      destination: link.dataset.destination,
      ...(model && { model }),
    });
    return;
  }

  // A summary click fires before the native toggle. Ignore closes and
  // automatic opens when navigating to a URL fragment.
  if (event.type === "click") {
    const summary = event.target.closest("details.accordion:not([open]) > summary");
    if (summary?.parentElement) track("Model opened", { model: summary.parentElement.id });
  }
}

export function RegistryAnalytics() {
  useEffect(() => {
    if (!enabled) return;
    document.addEventListener("click", trackClick);
    document.addEventListener("auxclick", trackClick);
    return () => {
      document.removeEventListener("click", trackClick);
      document.removeEventListener("auxclick", trackClick);
    };
  }, []);

  return enabled ? <Analytics /> : null;
}
