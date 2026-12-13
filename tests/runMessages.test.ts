import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EntryAccordion } from "@/components/EntryAccordion";
import { loadModels } from "@/lib/models";
import { runError } from "@/lib/runMessages";

test("entry actions describe what visitors get", () => {
  const models = loadModels();
  for (const [slug, label] of [
    ["learned-flight", "RUN MODEL"],
    ["aragnation", "VIEW CODE"],
    ["the-market-is-talking", "VIEW SNAPSHOT"],
    ["perception-chamber-canary", "VIEW WEIGHTS"],
    ["chatevm", "REPLAY TOKEN"],
  ]) {
    const entry = models.find((model) => model.slug === slug);
    assert.ok(entry);
    const markup = renderToStaticMarkup(createElement(EntryAccordion, {
      entry, index: 1, defaultOpen: true,
    }));
    assert.ok(markup.includes(label), slug);
    assert.doesNotMatch(markup, /live check|run check|byte-for-byte|expectedReturnBytes/i);
  }
});

test("visitor errors keep server diagnostics out of the page", () => {
  const diagnostic = "host-a: malformed JSON-RPC response";
  for (const message of [
    runError({ status: "unreachable", message: diagnostic }),
    runError({ status: "disagreement", observations: [diagnostic] }),
    runError({ status: "reverted", reason: diagnostic }),
  ]) {
    assert.ok(message.length > 0);
    assert.ok(!message.includes(diagnostic));
  }
});
