import assert from "node:assert/strict";
import { chromium } from "playwright";
import profiles from "../../config/features.json" with { type: "json" };
import { browserOptions, portalUrl } from "./helpers.mjs";

const profile = profiles[process.env.SITE_VARIANT ?? "public"];
const routes = [
  "/system/organizations/",
  "/system/contributors/",
  "/system/contributors/assessments/",
  "/system/locations/",
  "/system/functions/",
  "/system/goals/",
  ...(profile.activities ? ["/system/activities/"] : []),
  ...(profile.pooledFunds ? ["/system/pooled-funds/"] : []),
  "/secretariat/",
  ...(profile.programmeBudget
    ? [
        "/secretariat/programme-budget/",
        "/secretariat/programme-budget/contributors/",
      ]
    : []),
  ...(profile.peacekeepingBudget
    ? [
        "/secretariat/peacekeeping-budget/",
        "/secretariat/peacekeeping-budget/contributors/",
      ]
    : []),
  ...(profile.peaceOperations
    ? ["/secretariat/peacekeeping-budget/peace-operations/"]
    : []),
  ...(profile.trustFunds
    ? ["/secretariat/trust-funds/", "/secretariat/trust-funds/contributors/"]
    : []),
];

const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const route of routes) {
    await page.goto(`${portalUrl}${route}`, { waitUntil: "networkidle" });
    assert.equal(
      await page.locator("main h1").count(),
      1,
      `${route}: one route title`,
    );
    // The introduction and the source sentence form one paragraph.
    const intro = page.locator("main h1 + p");
    assert.ok(
      (await intro.getByRole("link").count()) > 0,
      `${route}: the page summary names its sources with links`,
    );
    for (const link of await intro.getByRole("link").all()) {
      assert.equal(
        await link.evaluate((el) => getComputedStyle(el).fontWeight),
        "600",
        `${route}: semibold source links`,
      );
    }
    // Every data page ends with About the data and its methodology link.
    const footer = page.locator("[data-page-references]");
    assert.equal(await footer.count(), 1, `${route}: one About the data block`);
    assert.equal(
      await footer.locator("[data-methodology-link]").count(),
      1,
      `${route}: footer links to sources and methodology`,
    );
    // Major sections (Financial flows, Questions about this page, Related
    // pages) share one tier, one step above chart titles.
    const sections = await page
      .locator('main [data-content-heading="section"]')
      .evaluateAll((items) =>
        items.map((el) => ({
          text: el.textContent.trim(),
          size: getComputedStyle(el).fontSize,
          weight: getComputedStyle(el).fontWeight,
        })),
      );
    for (const { text, size, weight } of sections)
      assert.deepEqual(
        { size, weight },
        { size: "20px", weight: "600" },
        `${route}: section heading ${text}`,
      );
    // Related-page groups are quiet labels, not headings that compete.
    for (const group of await page
      .locator("[data-related-data-group] > h3")
      .all())
      assert.deepEqual(
        await group.evaluate((el) => ({
          size: getComputedStyle(el).fontSize,
          weight: getComputedStyle(el).fontWeight,
        })),
        { size: "14px", weight: "500" },
        `${route}: related-page group label`,
      );
    const headings = await page
      .locator("main h1, main h2, main h3, main h4")
      .evaluateAll((items) =>
        items
          .filter((el) => el.getBoundingClientRect().height > 0)
          .map((el) => ({
            level: Number(el.tagName.slice(1)),
            text: el.textContent.trim(),
          })),
      );
    let previous = 0;
    for (const heading of headings) {
      assert.ok(
        heading.level <= previous + 1,
        `${route}: skipped heading level before ${heading.text}`,
      );
      previous = heading.level;
    }
    const charts = await page
      .locator('[data-content-heading="chart"]')
      .evaluateAll((items) =>
        items.map((el) => ({
          size: getComputedStyle(el).fontSize,
          weight: getComputedStyle(el).fontWeight,
        })),
      );
    for (const chart of charts)
      assert.deepEqual(chart, { size: "18px", weight: "500" }, route);
    assert.equal(
      await page.getByRole("heading", { name: /^Explore trends/ }).count(),
      0,
      route,
    );
    for (const anchor of await page
      .locator('[data-content-heading="section"] a')
      .all()) {
      const href = await anchor.getAttribute("href");
      assert.ok(await page.locator(href).count(), `${route}: ${href} resolves`);
      await anchor.focus();
      await page.waitForFunction(
        (el) => getComputedStyle(el.querySelector("svg")).opacity === "1",
        await anchor.elementHandle(),
      );
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of ["/system/contributors/assessments/", "/secretariat/"]) {
    await page.goto(`${portalUrl}${route}`, { waitUntil: "networkidle" });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `${route}: mobile fit`,
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "Route H1s, intro sources, page footers, heading hierarchy and tiers, section anchors and mobile fit passed.",
  );
} finally {
  await browser.close();
}
