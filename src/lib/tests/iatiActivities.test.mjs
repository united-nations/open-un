import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const {
  activityFilters,
  countriesInSearch,
  filterActivities,
  hasActivityFilter,
  IATI_ORGANIZATIONS,
  NO_ACTIVITY_FILTERS,
  shardOf,
  sumBy,
  withActivityFilters,
} = await moduleAt("src/lib/iatiActivities.ts");
const read = (file) =>
  JSON.parse(fs.readFileSync(`public/data/${file}`, "utf8"));
const data = read("iati-activities-2025.json");

test("the detail file of an activity is the one the export wrote", () => {
  for (const shard of [0, 7, 255])
    for (const id of Object.keys(read(`iati-activities/${shard}.json`)))
      assert.equal(shardOf(id), shard, id);
});

test("a country is named in a search only as whole words", () => {
  assert.deepEqual(countriesInSearch(data, "water nigeria"), ["NGA"]);
  assert.deepEqual(countriesInSearch(data, "Somalia, health"), ["SOM"]);
});

test("the reviewed organizations are those in the data", () => {
  assert.deepEqual(
    data.organizations.map(({ name }) => name).sort(),
    [...IATI_ORGANIZATIONS].sort(),
  );
});

test("filters survive the URL and keep other keys", () => {
  const filters = {
    q: "santé & eau",
    country: "MOZ",
    organization: "UNICEF",
    sector: "health",
    support: true,
  };
  const search = withActivityFilters("?year=2024", filters);
  assert.deepEqual(activityFilters(search), filters);
  assert.equal(new URLSearchParams(search).get("year"), "2024");
  assert.equal(withActivityFilters(search, NO_ACTIVITY_FILTERS), "?year=2024");
  assert.equal(hasActivityFilter({ ...NO_ACTIVITY_FILTERS, q: "  " }), false);
});

test("the search ignores case and diacritics and needs every word", () => {
  const sample = {
    ...data,
    activities: [
      [
        "a",
        "Santé maternelle",
        0,
        "MOZ",
        [
          ["health", 60],
          ["water", 40],
        ],
        5,
        0,
        2021,
      ],
      ["b", "Direct support costs", 0, "MOZ", "other", 4, 1, 0],
      ["c", "Health", 1, "KEN", "health", -2, 0, 0],
    ],
  };
  const ids = (change) =>
    filterActivities(sample, { ...NO_ACTIVITY_FILTERS, ...change }).rows.map(
      (row) => row[0],
    );
  assert.deepEqual(ids({ q: "SANTE mozambique" }), ["a"]);
  assert.deepEqual(ids({ q: "sante kenya" }), []);
  assert.deepEqual(ids({ country: "MOZ" }), ["a"]);
  assert.deepEqual(ids({ country: "MOZ", support: true }), ["a", "b"]);
  assert.equal(
    filterActivities(sample, { ...NO_ACTIVITY_FILTERS, country: "MOZ" })
      .hiddenSupport,
    1,
  );
  assert.deepEqual(sumBy(sample.activities, "sector"), [
    ["other", 4],
    ["water", 2],
    ["health", 1],
  ]);
  assert.deepEqual(sumBy([sample.activities[0]], "country", "water"), [
    ["MOZ", 2],
  ]);
  assert.deepEqual(ids({ sector: "water" }), ["a"]);
  assert.deepEqual(ids({ q: "maternelles" }), ["a"]);
  assert.deepEqual(countriesInSearch(data, "education mozambique"), ["MOZ"]);
});
