import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EntryAccordion } from "@/components/EntryAccordion";
import { OutputPreview } from "@/components/OutputPreview";
import { prepareCall, prepareOriginal } from "@/lib/callInput";
import { loadModels, parseModelEntry, relatedModels } from "@/lib/models";
import { decodePreview } from "@/lib/preview";

const entries = loadModels();
const generator = entries.find(entry => entry.slug === "neuralady")!;
const upscaler = entries.find(entry => entry.slug === "neuralady-upscaler")!;

test("Neuralady entries link to each other and only the upscaler reads a comparison", () => {
  for (const [entry, other] of [[generator, upscaler], [upscaler, generator]]) {
    const related = relatedModels(entry, entries);
    const html = renderToStaticMarkup(createElement(EntryAccordion, { entry, index: 1, related }));
    assert.ok(html.includes(`href="#${other.slug}"`));
  }
  assert.equal(prepareOriginal(generator), undefined);
  assert.equal(upscaler.call.input?.example, "459");
});

test("the two pixels calls use the same ID across the minted range", () => {
  for (const id of [1, 459, 810, 1024]) {
    const output = prepareCall(upscaler, String(id));
    const source = prepareOriginal(output);
    assert.ok(source);
    assert.equal(source.address, "0x11239f611346620Aa7404a665E8fc264A79fEE51");
    assert.equal(output.address, "0x370B3B7997da75985bd1Fb5805489BaB40759151");
    assert.equal(output.call.calldata, "0x8da7f232" + id.toString(16).padStart(64, "0"));
    assert.equal(source.call.calldata, output.call.calldata);
    assert.equal(prepareOriginal(source), undefined);
    assert.deepEqual(source.preview, generator.preview);
    for (const [target, width] of [[source, 32], [output, 128]] as const) {
      const decoded = decodePreview(target.preview!, "0x" + "ff0080".repeat(width * width));
      assert.ok(decoded?.kind === "image");
      assert.equal(decoded.width, width);
      assert.equal(decoded.height, width);
      assert.equal(decoded.channels, 3);
    }
  }
  for (const id of ["0", "000", "1025"]) {
    assert.throws(() => prepareCall(upscaler, id), /from 1 to 1024/);
  }
});

test("only RGB images can declare an original portrait", () => {
  const preview = { ...upscaler.preview, kind: "grayscale-image" };
  assert.throws(() => parseModelEntry({ ...upscaler, preview }, "neuralady-upscaler.json"), /schema validation/);
});

test("the comparison labels the original first and renders both images at native resolution", () => {
  const original = decodePreview(generator.preview!, "0x" + "000000".repeat(32 * 32));
  const decoded = decodePreview(upscaler.preview!, "0x" + "ffffff".repeat(128 * 128));
  assert.ok(original?.kind === "image" && decoded?.kind === "image");
  const props = { spec: upscaler.preview!, slug: upscaler.slug, address: upscaler.address, decoded };
  const html = renderToStaticMarkup(createElement(OutputPreview, { ...props, original }));
  assert.match(html, /Original.*32×32.*width="32" height="32".*Upscaled.*128×128.*width="128" height="128"/);
  const single = renderToStaticMarkup(createElement(OutputPreview, props));
  assert.doesNotMatch(single, /Original/);
  assert.match(single, /width="128" height="128"/);
});
