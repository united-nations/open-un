// Trust-fund contributor data: the contributor rows and statement
// adjustments add up to the revenue in each statement, and the sidebar
// statement line finds the difference of one fund.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

test("trust-fund statement: contributor rows + adjustments = statement total, every year", async () => {
  const { trustFundStatementReconciliation } = await moduleAt(
    "src/lib/trustFundStatement.ts",
  );
  for (const name of fs.readdirSync("public/data")) {
    if (!/^trust-fund-contributors-\d{4}\.json$/.test(name)) continue;
    const data = JSON.parse(fs.readFileSync(`public/data/${name}`, "utf8"));
    const result = trustFundStatementReconciliation(data);
    assert.ok(result.balanced, name);
  }
  const broken = trustFundStatementReconciliation({
    meta: {
      contributor_total_usd: 10,
      adjustment_total_usd: -2,
      unallocated_residual_usd: 0,
      statement_total_usd: 9,
    },
    adjustments: [{ label: "x", amount_usd: -2 }],
  });
  assert.equal(broken.balanced, false);
});

test("trust-fund sidebar: CER 2022 statement line shows the 24.8M difference", async () => {
  const { fundStatementLine } = await moduleAt("src/lib/trustFundStatement.ts");
  const data = JSON.parse(
    fs.readFileSync("public/data/trust-fund-contributors-2022.json", "utf8"),
  );
  const line = fundStatementLine(data, new Set(["CER"]));
  assert.equal(line.statement, 469854630 + 1647419);
  assert.ok(Math.abs(line.difference / 1e6 - 24.76) < 0.01);
  assert.equal(fundStatementLine(data, new Set(["NO-SUCH-FUND"])), null);
});
