import assert from "node:assert/strict";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { defaultPageYear, pageYears } = await moduleAt("src/lib/pageYears.ts");
const { DEFAULT_YEAR } = await moduleAt("src/lib/yearParam.ts");
const { default: manifest } = await moduleAt("public/data/manifest.json");

const latest = (years) => Math.max(...years);

test("a page opens on its own latest year", () => {
  assert.equal(
    defaultPageYear(pageYears("/system/contributors/"), "expenditure"),
    latest(manifest.donors.years),
  );
  assert.equal(
    defaultPageYear(
      pageYears("/secretariat/programme-budget/contributors"),
      "expenditure",
    ),
    latest(manifest.regularBudgetContributors.years),
  );
  // Peacekeeping keys are the first year of the cycle; the page year is the
  // year in which the cycle ends.
  assert.equal(
    defaultPageYear(
      pageYears("/secretariat/peacekeeping-budget/contributors"),
      "expenditure",
    ),
    latest(manifest.peacekeepingContributors.years) + 1,
  );
});

test("a budget page opens on the latest year of the stage", () => {
  const page = pageYears("/secretariat/programme-budget");
  assert.equal(
    defaultPageYear(page, "expenditure"),
    latest(manifest.budgetPpb.years),
  );
  assert.equal(
    defaultPageYear(page, "approved"),
    latest(manifest.budgetPpbApproved.years),
  );
  assert.equal(
    defaultPageYear(page, "proposed"),
    latest(manifest.budgetPpbProposed.years),
  );
  const peacekeeping = pageYears("/secretariat/peacekeeping-budget/");
  assert.equal(
    defaultPageYear(peacekeeping, "expenditure"),
    latest(manifest.budgetPko.years) + 1,
  );
});

test("a calendar page ignores the stage", () => {
  const page = pageYears("/system/organizations");
  assert.equal(
    defaultPageYear(page, "approved"),
    defaultPageYear(page, "expenditure"),
  );
});

test("off data pages, and on a page without years, DEFAULT_YEAR", () => {
  assert.equal(defaultPageYear(undefined, "expenditure"), DEFAULT_YEAR);
  assert.equal(
    defaultPageYear(pageYears("/about"), "expenditure"),
    DEFAULT_YEAR,
  );
  assert.equal(
    defaultPageYear({ years: [], kind: "calendar" }, "expenditure"),
    DEFAULT_YEAR,
  );
});

test("a stage without years falls back to all years of the page", () => {
  const page = {
    years: [2020, 2021],
    kind: "calendar",
    stages: { expenditure: [], approved: [2020, 2021], proposed: [2021] },
  };
  assert.equal(defaultPageYear(page, "expenditure"), 2021);
});
