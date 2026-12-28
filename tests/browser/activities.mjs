import assert from "node:assert/strict";
import { chromium } from "playwright";
import profiles from "../../config/features.json" with { type: "json" };
import { browserOptions, detailPanel, portalUrl } from "./helpers.mjs";

const flags = profiles[process.env.SITE_VARIANT ?? "public"];
const route = `${portalUrl}/system/activities/`;
const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 900 },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));

  const response = await page.goto(route, { waitUntil: "networkidle" });
  assert.equal(response.status(), flags.activities ? 200 : 404);
  if (flags.activities) {
    const query = () => new URL(page.url()).searchParams;
    // From the directory to a country, a search and back.
    await page.getByRole("button", { name: "Mozambique", exact: true }).click();
    await page
      .getByText("UNICEF published little or no activity data for Mozambique")
      .waitFor();
    assert.equal(query().get("country"), "MOZ");
    await page
      .getByRole("searchbox", { name: "Search activities" })
      .fill("girls");
    await page.waitForURL(/q=girls/);
    await page.getByRole("button", { name: "Clear all" }).click();
    await page.getByRole("heading", { name: "Countries and areas" }).waitFor();
    assert.equal(page.url(), route);
    await page.goBack();
    await page.waitForURL(/q=girls/);

    // One organization: breakdowns, support costs and the panel.
    await page.goto(`${route}?organization=WFP`, { waitUntil: "networkidle" });
    await page
      .getByRole("heading", { name: "WFP expenditure by country" })
      .waitFor();
    const status = page.locator("#activities").getByRole("status");
    const before = await status.innerText();
    await page
      .getByRole("switch", {
        name: "Include programme support and administration",
      })
      .click();
    await page.waitForFunction(
      (text) =>
        document.querySelector('#activities p[role="status"]').textContent !==
        text,
      before,
    );
    assert.equal(query().get("support"), "1");
    await page
      .getByRole("group", { name: "WFP: activities by expenditure" })
      .getByRole("button")
      .first()
      .click();
    const panel = detailPanel(page);
    await panel.getByText("Expenditure by year").waitFor();
    assert.match(page.url(), /#activity=XM-DAC-41140/);
    assert.equal(
      await panel.getByRole("link", { name: /More on the WFP/ }).count(),
      1,
    );
    await panel.getByRole("button", { name: /Close activity/ }).click();
    await panel.waitFor({ state: "detached" });

    // A shared link to an activity opens it, also in a year without data.
    for (const query of ["?country=MOZ", "?year=2019"]) {
      await page.goto("about:blank");
      await page.goto(
        `${route}${query}#activity=XM-DAC-41114-OUTPUT-00117637`,
        { waitUntil: "networkidle" },
      );
      await detailPanel(page).getByText("Expenditure by year").waitFor();
    }

    // An activity without sectors.
    await page.goto("about:blank");
    await page.goto(`${route}#activity=XM-DAC-41301-640362`, {
      waitUntil: "networkidle",
    });
    await detailPanel(page).getByText("Expenditure by year").waitFor();

    // The tab leads to the start view, also from a filtered list.
    await page.goto(`${route}?country=KEN`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Remove filter: Kenya" }).waitFor();
    await page
      .getByRole("link", { name: "Activities", exact: true })
      .last()
      .click();
    await page.getByRole("heading", { name: "Countries and areas" }).waitFor();

    // From a country panel on this page to the list of that country.
    await page.goto(`${route}?q=election&organization=UNDP#country=TCD`, {
      waitUntil: "networkidle",
    });
    await detailPanel(page)
      .getByRole("link", { name: "Projects and activities in Chad" })
      .click();
    await detailPanel(page).waitFor({ state: "detached" });
    await page.getByRole("button", { name: "Remove filter: Chad" }).waitFor();
    assert.equal(query().get("q"), null);

    // A filter cleared while a search is pending stays cleared.
    await page
      .getByRole("searchbox", { name: "Search activities" })
      .pressSequentially("water");
    await page.getByRole("button", { name: "Remove filter: Chad" }).click();
    await page.waitForTimeout(500);
    assert.equal(query().get("country"), null);
    assert.equal(query().get("q"), "water");

    // From a country panel to its list.
    await page.goto(`${portalUrl}/system/locations/?year=2024#country=KEN`, {
      waitUntil: "networkidle",
    });
    await detailPanel(page)
      .getByRole("link", { name: "Projects and activities in Kenya" })
      .click();
    await page.waitForURL(/\/system\/activities\/\?year=2024&country=KEN/);
    await page.getByText(/activities with expenditure in 2024/).waitFor();

    // Narrow screens do not scroll sideways.
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    );
  }

  // Earmarked ODA in the contributor panel.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${portalUrl}/system/contributors/?year=2024#donor=Germany`, {
    waitUntil: "networkidle",
  });
  await detailPanel(page).waitFor();
  const oda = page.locator("[data-oda-section]");
  if (flags.oda) {
    await oda.getByText("Total 2024").waitFor();
    assert.match(await oda.innerText(), /Do not add the two/);
  } else assert.equal(await oda.count(), 0);
  assert.deepEqual(errors, []);
  console.log("Activities and earmarked ODA checks passed.");
} finally {
  await browser.close();
}
