import assert from "node:assert/strict";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const {
  ASSESSMENT_GROUP,
  ORGANIZATION_MEASURE,
  pageHref,
  viewInSearch,
  viewSearch,
  withView,
} = await moduleAt("src/lib/viewParams.ts");

test("reads the view from the query, else the default", () => {
  assert.equal(viewInSearch(ASSESSMENT_GROUP, ""), "contributors");
  assert.equal(
    viewInSearch(ASSESSMENT_GROUP, "?by=organization"),
    "organizations",
  );
  assert.equal(
    viewInSearch(ASSESSMENT_GROUP, "?by=contributor"),
    "contributors",
  );
  assert.equal(
    viewInSearch(ASSESSMENT_GROUP, "?by=organizations"),
    "contributors",
  );
  assert.equal(
    viewInSearch(ORGANIZATION_MEASURE, "?year=2024&measure=revenue"),
    "revenue",
  );
  assert.equal(
    viewInSearch(ORGANIZATION_MEASURE, "?measure=staff"),
    "expenditure",
  );
});

test("writes the view and keeps other keys and the hash", () => {
  assert.equal(
    withView(
      ASSESSMENT_GROUP,
      "http://x/system/contributors/assessments/?year=2024#entity=WHO",
      "organizations",
    ),
    "/system/contributors/assessments/?year=2024&by=organization#entity=WHO",
  );
  assert.equal(
    withView(
      ASSESSMENT_GROUP,
      "/system/contributors/assessments/?by=organization&year=2024#donor=x",
      "contributors",
    ),
    "/system/contributors/assessments/?year=2024#donor=x",
  );
  assert.equal(
    withView(ORGANIZATION_MEASURE, "/system/organizations/", "revenue"),
    "/system/organizations/?measure=revenue",
  );
});

test("links open a page on a view", () => {
  assert.equal(viewSearch(ASSESSMENT_GROUP, "contributors"), "");
  assert.equal(
    viewSearch(ASSESSMENT_GROUP, "organizations"),
    "by=organization",
  );
  assert.equal(viewSearch(ORGANIZATION_MEASURE, "revenue"), "measure=revenue");
  assert.equal(
    pageHref(
      "/system/contributors/assessments",
      viewSearch(ASSESSMENT_GROUP, "organizations"),
    ),
    "/system/contributors/assessments/?by=organization",
  );
  assert.equal(pageHref("/system/contributors"), "/system/contributors");
  for (const [choice, view] of [
    [ASSESSMENT_GROUP, "organizations"],
    [ORGANIZATION_MEASURE, "revenue"],
  ])
    assert.equal(viewInSearch(choice, `?${viewSearch(choice, view)}`), view);
});
