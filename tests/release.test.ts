import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { version } from "@/package.json";
import { renderSocialImage } from "@/scripts/og";

test("the lockfile matches the site version", () => {
  const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
  assert.equal(lock.version, version);
  assert.equal(lock.packages[""].version, version);
});

test("the social image matches the current release and model count", async () => {
  const expected = await renderSocialImage();
  const actual = readFileSync("public/og.png");
  assert.ok(actual.equals(expected), "Run npm run og and include public/og.png in the PR.");
});
