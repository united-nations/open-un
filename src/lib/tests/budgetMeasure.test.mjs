import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { budgetMeasureLabel, budgetBasisBreakNote } = await moduleAt(
  "src/lib/budgetMeasure.ts",
);
const { budgetFundingPoint } = await moduleAt("src/lib/budgetFunding.ts");
const { hasLineGaps } = await moduleAt(
  "src/components/charts/trendCoverage.ts",
);
const manifest = JSON.parse(
  fs.readFileSync("public/data/manifest.json", "utf8"),
);
const KEYS = ["regular_budget", "other_assessed", "extrabudgetary"];

test("measure labels: approved and proposed never say expenditure", () => {
  assert.equal(
    budgetMeasureLabel({ measure: "approved" }),
    "Approved regular budget",
  );
  assert.equal(
    budgetMeasureLabel({
      measure: "proposed",
      basis: { recosting: "estimate_before_recosting" },
    }),
    "Proposed regular budget, before recosting",
  );
  assert.equal(
    budgetMeasureLabel({
      measure: "proposed",
      basis: { recosting: "no_recosting" },
    }),
    "Proposed regular budget",
  );
  assert.throws(() =>
    budgetMeasureLabel({ measure: "proposed", basis: { recosting: "x" } }),
  );
  assert.throws(() => budgetMeasureLabel({ measure: "planned" }));
  for (const [key, stem] of [
    ["budgetPpbApproved", "budget-ppb-approved"],
    ["budgetPpbProposed", "budget-ppb-proposed"],
  ])
    for (const year of manifest[key].years) {
      const meta = JSON.parse(
        fs.readFileSync(`public/data/${stem}-${year}.json`, "utf8"),
      ).meta;
      assert.doesNotMatch(budgetMeasureLabel(meta), /xpenditure/, stem);
    }
});

test("gaps note: a series never reported is not a gap; a missing year is", () => {
  const point = (year, value) => ({
    year,
    regular_budget: value,
    other_assessed: null,
    extrabudgetary: null,
  });
  const full = [point("2024", 1), point("2025", 2)];
  assert.equal(hasLineGaps(full, KEYS), false);
  // A trailing year without the node ends the line; it does not break it.
  assert.equal(hasLineGaps([...full, budgetFundingPoint(2026)], KEYS), false);
  assert.equal(
    hasLineGaps(
      [point("2023", 1), budgetFundingPoint(2024), point("2025", 2)],
      KEYS,
    ),
    true,
  );
});

test("approved and proposed nodes in every year have no gaps note", () => {
  for (const [key, stem] of [
    ["budgetPpbApproved", "budget-ppb-approved"],
    ["budgetPpbProposed", "budget-ppb-proposed"],
  ]) {
    const files = manifest[key].years.map((year) =>
      JSON.parse(fs.readFileSync(`public/data/${stem}-${year}.json`, "utf8")),
    );
    const byId = files.map((file) => new Map(file.nodes.map((n) => [n.id, n])));
    let checked = 0;
    for (const node of files.at(-1).nodes) {
      const nodes = byId.map((map) => map.get(node.id));
      if (nodes.some((item) => !item)) continue;
      const points = nodes.map((item, index) =>
        budgetFundingPoint(manifest[key].years[index], item),
      );
      // Every year has the node: a note would be false.
      if (points.every((point) => KEYS.some((k) => point[k] !== null))) {
        assert.equal(hasLineGaps(points, KEYS), false, `${stem} ${node.id}`);
        checked += 1;
      }
    }
    assert.ok(checked > 100, `${stem}: ${checked}`);
  }
});

test("a node without a published value is 'Not published', never $0", async () => {
  const { formatBudgetNode } = await moduleAt("src/lib/budgetFunding.ts");
  const node = { id: "x", amount: 0, values: {}, notPublished: true };
  assert.equal(formatBudgetNode(node), "Not published");
  assert.equal(formatBudgetNode({ ...node, notPublished: false }), "$0");
});

test("a trend across recosting bases says so", () => {
  const after = {
    measure: "proposed",
    basis: { recosting: "estimate_after_recosting" },
  };
  const before = {
    measure: "proposed",
    basis: { recosting: "estimate_before_recosting" },
  };
  const note = budgetBasisBreakNote([
    { year: 2022, meta: before },
    { year: 2021, meta: after },
    { year: 2023, meta: before },
  ]);
  assert.match(note, /2021: after recosting; 2022–2023: before recosting/);
  assert.equal(
    budgetBasisBreakNote([
      { year: 2022, meta: before },
      { year: 2023, meta: before },
    ]),
    undefined,
  );
  assert.equal(
    budgetBasisBreakNote([{ year: 2022, meta: { measure: "approved" } }]),
    undefined,
  );
});

test("the proposed files on the year selector are not on one basis", () => {
  const years = manifest.budgetPpbProposed.years;
  const rows = years.map((year) => ({
    year,
    meta: JSON.parse(
      fs.readFileSync(`public/data/budget-ppb-proposed-${year}.json`, "utf8"),
    ).meta,
  }));
  const note = budgetBasisBreakNote(rows);
  // Decision F06 (open): 2021 stays after recosting until the 29B detail is
  // available before recosting; the trend must name the break.
  if (years.includes(2021)) assert.match(note, /2021: after recosting/);
  // A/81/6 (Introduction), paras 14 (g) and 16 (b): no recosting from 2027.
  if (years.includes(2027)) {
    assert.match(note, /–2026: before recosting; 2027: estimate, no recosting/);
    assert.equal(
      budgetMeasureLabel(rows.find((row) => row.year === 2027).meta),
      "Proposed regular budget",
    );
  }
});
