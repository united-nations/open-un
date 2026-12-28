// Data downloads: every builder runs on the current data, its controls pass,
// and every file has the disclaimer, the source and the page's notes.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { moduleAt } from "./moduleAt.mjs";

/** Runs `code` in a child process with the given build profile. */
function inVariant(variant, code) {
  const output = execFileSync(
    process.execPath,
    ["--input-type=module", "-e", code],
    {
      encoding: "utf8",
      env: { ...process.env, NEXT_PUBLIC_SITE_VARIANT: variant },
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  return JSON.parse(output.trim().split("\n").at(-1));
}

const RUN_BUILDERS = `
import fs from "node:fs";
import path from "node:path";
import { moduleAt } from "./src/lib/tests/moduleAt.mjs";
const { DOWNLOAD_PAGES } = await moduleAt("src/lib/downloads/pages.ts");
const { downloadBuilder, downloadFooter, checkRegistry } = await moduleAt("src/lib/downloads/registry.ts");
const { buildReadme } = await moduleAt("src/lib/downloads/readme.ts");
const { ROW_TYPES } = await moduleAt("src/lib/downloads/types.ts");
const { isRouteEnabled } = await moduleAt("src/lib/navigation.ts");
checkRegistry();
const reader = { json: (file) => JSON.parse(fs.readFileSync(path.join("public/data", file), "utf8")) };
const result = {};
for (const page of DOWNLOAD_PAGES) {
  if (!isRouteEnabled(page.route)) continue;
  const builder = downloadBuilder(page.route);
  const { tables, sourceDates } = builder.build(reader);
  const readme = buildReadme({ page, footer: downloadFooter(page.route), notes: builder.notes, tables, sourceDates, generatedAt: "2026-01-01T00:00:00Z" });
  const problems = [];
  for (const table of tables) {
    const keys = table.columns.map((c) => c.key);
    if (!table.rows.length) problems.push(table.name + ": no rows");
    for (const column of table.columns)
      if (!column.description) problems.push(table.name + "." + column.key + ": no description");
    table.rows.forEach((row, i) => {
      for (const key of keys) if (row[key] === undefined) problems.push(table.name + " row " + i + ": no " + key);
      if ("row_type" in row && !(row.row_type in ROW_TYPES)) problems.push(table.name + " row " + i + ": row_type " + row.row_type);
    });
  }
  result[page.route] = {
    tables: tables.map((t) => ({ name: t.name, rows: t.rows.length, columns: t.columns.map((c) => c.key) })),
    headings: readme.sections.map((s) => s.heading),
    text: readme.sections.flatMap((s) => [s.heading, ...s.paragraphs]).join("\\n"),
    problems: problems.slice(0, 20),
  };
}
console.log(JSON.stringify(result));
`;

test("every data page with a footer has a download page or is out of scope", async () => {
  const { DOWNLOAD_PAGES } = await moduleAt("src/lib/downloads/pages.ts");
  const { PAGES } = await moduleAt("content/pages.ts");
  const routes = new Set(DOWNLOAD_PAGES.map(({ route }) => route));
  const outOfScope = new Set([
    "/",
    "/system/pooled-funds",
    "/system/activities",
    "/secretariat/peacekeeping-budget/peace-operations",
  ]);
  for (const { path: route } of Object.values(PAGES))
    assert.ok(routes.has(route) || outOfScope.has(route), route);
  const slugs = DOWNLOAD_PAGES.map(({ slug }) => slug);
  assert.equal(new Set(slugs).size, slugs.length);
});

test("the public profile has no downloads (no portal pages)", () => {
  const result = inVariant("landing", RUN_BUILDERS);
  assert.deepEqual(result, {});
});

for (const variant of ["public", "extended"]) {
  test(`every ${variant} download builds, passes its controls and has the README`, () => {
    const result = inVariant(variant, RUN_BUILDERS);
    assert.equal(Object.keys(result).length, 13);
    for (const [route, page] of Object.entries(result)) {
      assert.deepEqual(page.problems, [], route);
      for (const heading of [
        "About this file",
        "Disclaimer",
        "Source",
        "How to cite",
        "How to read the data",
        "Tables",
      ])
        assert.ok(page.headings.includes(heading), `${route}: ${heading}`);
      assert.match(page.text, /authoritative source/, route);
      assert.doesNotMatch(page.text, /\bspending\b|workbook/i, route);
      for (const table of page.tables)
        for (const column of table.columns)
          assert.doesNotMatch(column, /spending/, `${route} ${column}`);
    }
    // Files that the profile hides never go into a download.
    const contributors = result["/secretariat/programme-budget/contributors"];
    assert.ok(
      contributors.tables.some(
        ({ name }) => name === "regular_budget_outstanding",
      ),
    );
    // The 2026 circular credits a 2024 surplus back (PK-01).
    assert.match(contributors.text, /298,939,700 US dollars/);
    // No notes on CEB data quality in the CEB downloads (owner decision).
    for (const route of ["/system/organizations", "/system/contributors"]) {
      assert.ok(
        !result[route].tables.some(({ name }) =>
          ["printed_report_differences", "withheld_contributions"].includes(
            name,
          ),
        ),
        route,
      );
      assert.doesNotMatch(
        result[route].text,
        /printed CEB report|source errors?|local currency|withheld/i,
        route,
      );
    }
    // Extracted data carries the extraction notice; CEB financial data does not.
    assert.match(
      result["/secretariat/programme-budget"].text,
      /figures are extracted from source documents/,
    );
    assert.doesNotMatch(
      result["/system/contributors"].text,
      /UNINFO|human resources/i,
    );
    assert.doesNotMatch(
      result["/system/locations"].text,
      /UNINFO|human resources/i,
    );
  });
}

test("the built index matches its profile when present", () => {
  const file = path.resolve("public/downloads/data/index.json");
  if (!fs.existsSync(file)) return;
  const index = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.ok(["landing", "public", "extended"].includes(index.siteVariant));
});

test("Secretariat overview download: the old Open UN columns; only the source's own repeated rows differ only in amount", () => {
  const result = inVariant(
    "extended",
    `
import fs from "node:fs";
import path from "node:path";
import { moduleAt } from "./src/lib/tests/moduleAt.mjs";
const { downloadBuilder } = await moduleAt("src/lib/downloads/registry.ts");
const reader = { json: (file) => JSON.parse(fs.readFileSync(path.join("public/data", file), "utf8")) };
const [table] = downloadBuilder("/secretariat").build(reader).tables;
const seen = new Set();
let duplicates = 0;
for (const row of table.rows) {
  const { amount, ...rest } = row;
  const key = JSON.stringify(rest);
  if (seen.has(key)) duplicates += 1;
  seen.add(key);
}
console.log(JSON.stringify({ rows: table.rows.length, duplicates, columns: Object.keys(table.rows[0]) }));
`,
  );
  assert.ok(result.rows > 2000);
  // The annual-report data itself has such rows (one fund-year in two rows);
  // the earlier Open UN download has 117 of them for 2019-2023.
  assert.equal(result.duplicates, 161);
  assert.deepEqual(result.columns, [
    "priority_area",
    "part_id",
    "part_description",
    "section_id",
    "section_description",
    "un_entity",
    "entity_code",
    "entity_name",
    "year",
    "financial_year",
    "amount",
    "source_type",
    "reference",
    "note",
    "fund_codes",
  ]);
});

test("downloads mark corrected peacekeeping assessment rows", () => {
  const result = inVariant(
    "extended",
    `
import fs from "node:fs";
import path from "node:path";
import { moduleAt } from "./src/lib/tests/moduleAt.mjs";
const { downloadBuilder } = await moduleAt("src/lib/downloads/registry.ts");
const reader = { json: (file) => JSON.parse(fs.readFileSync(path.join("public/data", file), "utf8")) };
const [assessments] = downloadBuilder("/secretariat/peacekeeping-budget/contributors").build(reader).tables;
const corrected = assessments.rows.filter((row) => row.source_correction);
console.log(JSON.stringify({
  corrected: corrected.map((row) => [row.cycle, row.mission_code].join(" ")),
  parts: corrected.reduce((n, row) => n + (row.source_correction.match(/printed as/g) ?? []).length, 0),
}));
`,
  );
  assert.ok(result.corrected.every((row) => row.startsWith("2023/24 ")));
  // data/peacekeeping-source-corrections.json lists 18 reviewed rows.
  assert.equal(result.parts, 18);
});
