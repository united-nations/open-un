import assert from "node:assert/strict";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { memberStateKeywords } = await moduleAt("src/lib/memberStateTerms.ts");

test("a Member State label gives its ISO3 code and aliases", () => {
  assert.deepEqual(memberStateKeywords("United States of America"), [
    "United States of America",
    "USA",
  ]);
  assert.ok(memberStateKeywords("Czechia").includes("Czech Republic"));
  assert.ok(memberStateKeywords("Côte d'Ivoire").includes("Cote d'Ivoire"));
  assert.ok(memberStateKeywords("Côte d'Ivoire").includes("CIV"));
});

test("an alias or a different spelling of the label finds the same terms", () => {
  assert.ok(memberStateKeywords("Turkey").includes("Türkiye"));
  assert.ok(memberStateKeywords("Cote d’Ivoire").includes("CIV"));
});

test("other labels have no keywords", () => {
  assert.deepEqual(memberStateKeywords("European Commission"), []);
  assert.deepEqual(memberStateKeywords("United States"), []);
  assert.deepEqual(memberStateKeywords(""), []);
});
