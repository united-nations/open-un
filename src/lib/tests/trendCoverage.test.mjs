import assert from "node:assert/strict";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { yearsWithData, isIsolatedPoint, trendTotalLabel, hasLineGaps } =
  await moduleAt("src/components/charts/trendCoverage.ts");

test("years with data count 0 and skip null, missing and NaN", () => {
  const rows = [
    { year: "2020", a: null, b: null },
    { year: "2021", a: 0 },
    { year: "2022", a: Number.NaN, b: 5 },
    { year: "2023" },
  ];
  assert.deepEqual(yearsWithData(rows, ["a", "b"]), ["2021", "2022"]);
  assert.deepEqual(yearsWithData(rows, ["a"]), ["2021"]);
});

test("isolated points have no reported neighbour", () => {
  const rows = [
    { a: 1 },
    { a: null },
    { a: 2 },
    { a: null },
    { a: 3 },
    { a: 0 },
  ];
  assert.equal(isIsolatedPoint(rows, 0, "a"), true);
  assert.equal(isIsolatedPoint(rows, 1, "a"), false);
  assert.equal(isIsolatedPoint(rows, 2, "a"), true);
  assert.equal(isIsolatedPoint(rows, 4, "a"), false);
  assert.equal(isIsolatedPoint([{ a: 7 }], 0, "a"), true);
});

test("total labels state what the sum covers", () => {
  assert.equal(trendTotalLabel({}), "Total");
  assert.equal(trendTotalLabel({ selected: true }), "Selected total");
  assert.equal(
    trendTotalLabel({ selected: true, partial: true }),
    "Selected total (reported series only)",
  );
  assert.equal(trendTotalLabel({ share: true }), "Total amount");
  assert.equal(
    trendTotalLabel({ unconsolidated: true }),
    "Sum (not consolidated)",
  );
});

const { shareRow } = await moduleAt("src/components/charts/trendCoverage.ts");

test("shares: a category outside the year's classification is a gap", () => {
  // Functions after 2018: no legacy Other. The shares of the four functions
  // stay available and legacy Other has no share (not 0 %).
  const row = { year: "2020", a: 30, b: 10 };
  assert.deepEqual(
    shareRow(row, ["a", "b", "legacy"], { outside: ["legacy"] }),
    {
      a: 75,
      b: 25,
      legacy: null,
    },
  );
  // Any other missing value makes the year's shares unavailable.
  assert.deepEqual(shareRow(row, ["a", "b", "legacy"]), {
    a: null,
    b: null,
    legacy: null,
  });
  // A reported value of an "outside" key still counts.
  assert.deepEqual(
    shareRow({ year: "2017", a: 30, b: 10, legacy: 40 }, ["a", "b", "legacy"], {
      outside: ["legacy"],
    }),
    { a: 37.5, b: 12.5, legacy: 50 },
  );
});

test("shares: negative values", () => {
  const row = { year: "2024", a: 30, b: -10 };
  assert.deepEqual(shareRow(row, ["a", "b"]), { a: null, b: null });
  assert.deepEqual(shareRow(row, ["a", "b"], { omitNegative: true }), {
    a: 100,
    b: 0,
  });
});

const gapRows = (values) =>
  Object.entries(values).map(([year, a]) => ({ year, a, b: 1 }));

test("a missing value between two reported years is a gap", () => {
  assert.equal(
    hasLineGaps(gapRows({ 2020: 1, 2021: null, 2022: 3 }), ["a"]),
    true,
  );
  assert.equal(
    hasLineGaps(gapRows({ 2020: 1, 2021: Number.NaN, 2022: 3 }), ["a"]),
    true,
  );
});

test("0 and negative values are reported, not gaps", () => {
  assert.equal(
    hasLineGaps(gapRows({ 2020: 1, 2021: 0, 2022: -3 }), ["a"]),
    false,
  );
});

test("missing values at the start or end are not gaps", () => {
  assert.equal(
    hasLineGaps(gapRows({ 2019: null, 2020: 1, 2021: 2, 2022: null }), ["a"]),
    false,
  );
  assert.equal(hasLineGaps(gapRows({ 2020: null, 2021: null }), ["a"]), false);
});

test("only the drawn keys count", () => {
  const data = gapRows({ 2020: 1, 2021: null, 2022: 3 });
  assert.equal(hasLineGaps(data, ["b"]), false);
  assert.equal(hasLineGaps(data, ["a", "b"]), true);
  assert.equal(hasLineGaps(data, []), false);
});

test("a year that the rows leave out between reported years is a gap", () => {
  assert.equal(hasLineGaps(gapRows({ 2019: 1, 2021: 2 }), ["a"]), true);
  assert.equal(hasLineGaps(gapRows({ 2019: 1, 2020: 2 }), ["a"]), false);
});

test("row order does not matter", () => {
  const data = [
    { year: "2022", a: 3 },
    { year: "2020", a: 1 },
    { year: "2021", a: 2 },
  ];
  assert.equal(hasLineGaps(data, ["a"]), false);
});
