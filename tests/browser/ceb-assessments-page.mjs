import assert from "node:assert/strict";
import { chromium, devices } from "playwright";
import {
  browserOptions,
  chooseRegions,
  chooseYear,
  detailPanel,
  panelYearSelector,
  portalUrl,
  selectedYearLabel,
  yearSelector,
  yearsWithData,
} from "./helpers.mjs";

async function assertSidebarPosition(page, section) {
  await page.waitForFunction(
    (el) => {
      const content = el.closest(".sidebar-scroll-content");
      const delta =
        el.getBoundingClientRect().top - content.getBoundingClientRect().top;
      const max = content.scrollHeight - content.clientHeight;
      return (
        content.scrollTop > 0 &&
        delta >= 0 &&
        (delta < 55 || Math.abs(content.scrollTop - max) < 3)
      );
    },
    await section.elementHandle(),
  );
}

const browser = await chromium.launch(browserOptions);
try {
  for (const mobile of [false, true]) {
    const page = await browser.newPage(
      mobile
        ? devices["iPhone 13"]
        : { viewport: { width: 1440, height: 1050 } },
    );
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (text) => {
            window.copiedSidebarLink = text;
          },
        },
      }),
    );
    await page.goto(`${portalUrl}/system/contributors/`, {
      waitUntil: "networkidle",
    });
    const nav = page.getByRole("navigation", {
      name: "UN System financials",
      exact: true,
    });
    const contributors = nav.getByRole("link", {
      name: "Contributors",
      exact: true,
    });
    const subnav = page.getByRole("navigation", {
      name: "UN System contributor views",
      exact: true,
    });
    assert.deepEqual(await subnav.getByRole("link").allTextContents(), [
      "Overview",
      "Assessed Contributions",
    ]);
    assert.equal(
      await nav.locator('a[href="/system/contributors/assessments/"]').count(),
      0,
    );
    const overview = subnav.getByRole("link", {
      name: "Overview",
      exact: true,
    });
    const assessments = subnav.getByRole("link", {
      name: "Assessed Contributions",
      exact: true,
    });
    assert.equal(await overview.getAttribute("aria-current"), "page");
    await assessments.click();
    await page.waitForURL(`${portalUrl}/system/contributors/assessments/`);
    assert.equal(await assessments.getAttribute("aria-current"), "page");
    assert.equal(await contributors.getAttribute("aria-current"), "page");
    const chart = page.getByRole("region", {
      name: "Assessed contributions and payments",
      exact: true,
    });
    const grouping = chart.getByRole("group", { name: "Group assessments by" });
    const byMemberState = grouping.getByRole("radio", {
      name: "By contributor",
    });
    const byOrganization = grouping.getByRole("radio", {
      name: "By organization",
    });
    const years = yearSelector(page);
    const initialYear = await selectedYearLabel(years);
    assert.deepEqual(await yearsWithData(years), ["2025", "2024"]);
    const legend = chart.getByRole("group", { name: "Assessment measures" });
    const display = chart.getByRole("group", { name: "Data view" });
    const regionFilter = chart.getByRole("button", { name: /^Region/ });
    const sourceParagraph = page.locator("p + p").filter({
      has: page.getByRole("link", {
        name: "CEB Financial Statistics",
        exact: true,
      }),
    });
    assert.match(
      await sourceParagraph.innerText(),
      /^Assessments and payments come from/,
    );
    const china = chart.getByRole("button", {
      name: "China",
      exact: true,
    });
    const un = chart.getByRole("button", {
      name: "UN Secretariat",
      exact: true,
    });
    await china.waitFor();
    assert.ok(await byMemberState.isChecked());
    assert.equal(await un.count(), 0);
    await legend
      .getByText(`Assessed contributions payable in ${initialYear}`, {
        exact: true,
      })
      .waitFor();
    // The year control sits in the chart header (yearSelector).
    const [groupBox, legendBox, displayBox, regionBox] = await Promise.all(
      [grouping, legend, display, regionFilter].map((control) =>
        control.boundingBox(),
      ),
    );
    const centerY = ({ y, height }) => y + height / 2;
    assert.ok(groupBox.y + groupBox.height <= legendBox.y);
    assert.ok(legendBox.y + legendBox.height <= displayBox.y);
    assert.ok(Math.abs(centerY(displayBox) - centerY(regionBox)) < 2);
    await chooseYear(years, "2025");
    await chart
      .getByText(/This view covers 28 organizations in 2025/)
      .waitFor();
    await chart
      .getByText(
        "Excluded from this view because payment data is unavailable: IRMCT.",
        { exact: true },
      )
      .waitFor();
    const completeTileDescription = await china.evaluate(
      (tile) =>
        document.getElementById(tile.getAttribute("aria-describedby"))
          .textContent,
    );
    assert.match(
      completeTileDescription,
      /China: .*%.*paid in 2025 towards 2025/,
    );
    assert.equal(
      await chart.getByText("Payment status unknown", { exact: true }).count(),
      0,
    );
    await chooseYear(years, "2024");
    await chart
      .getByText(/This view covers 28 organizations in 2024/)
      .waitFor();
    await chart
      .getByText(
        "Excluded from this view because payment data is unavailable: ICAO, IRMCT.",
        { exact: true },
      )
      .waitFor();
    assert.equal(
      await chart.getByText("Payment status unknown", { exact: true }).count(),
      0,
    );
    if (!mobile) {
      for (const [label, explanation] of [
        ["Assessed contributions payable in 2024", /required to pay.*2024/],
        ["Paid in 2024 towards 2024", /received in 2024.*same year/],
        [
          "Paid in 2024 towards earlier years",
          /received in 2024.*earlier years/,
        ],
      ]) {
        await legend.getByText(label, { exact: true }).hover();
        await page
          .getByRole("tooltip")
          .filter({ hasText: explanation })
          .waitFor();
      }
    }
    const prior = legend.getByRole("button", {
      name: "Paid in 2024 towards earlier years",
      exact: true,
    });
    const current = legend.getByRole("button", {
      name: "Paid in 2024 towards 2024",
      exact: true,
    });
    const tileDescription = () =>
      china.evaluate(
        (tile) =>
          document.getElementById(tile.getAttribute("aria-describedby"))
            .textContent,
      );
    assert.match(await tileDescription(), /Paid in 2024 towards 2024:/);
    await current.click();
    assert.equal(await current.getAttribute("aria-pressed"), "false");
    assert.doesNotMatch(await tileDescription(), /Paid in 2024 towards 2024:/);
    await prior.click();
    assert.equal(await prior.getAttribute("aria-pressed"), "false");
    await chooseRegions(chart, ["Asia"]);
    await display.getByRole("radio", { name: "List" }).locator("..").click();
    const list = chart.getByRole("group", { name: "Ranked chart data" });
    const chinaListItem = list.getByRole("button", { name: /^China / });
    await chinaListItem.waitFor();
    assert.doesNotMatch(
      await chinaListItem.innerText(),
      /paid in 2024 towards 2024/i,
    );
    await byOrganization.locator("..").click();
    assert.equal(await selectedYearLabel(years), "2024");
    assert.equal(await current.getAttribute("aria-pressed"), "false");
    assert.equal(await prior.getAttribute("aria-pressed"), "false");
    // The Region filter is in the contributors view only.
    assert.equal(await regionFilter.count(), 0);
    await list.getByText("UN Secretariat", { exact: true }).waitFor();
    for (const excluded of ["IRMCT", "ICAO"])
      assert.equal(
        await list.getByText(excluded, { exact: true }).count(),
        0,
        `${excluded} is excluded in 2024`,
      );
    await byMemberState.locator("..").click();
    assert.equal((await regionFilter.innerText()).trim(), "Region(1)");
    await current.click();
    assert.equal(await current.getAttribute("aria-pressed"), "true");
    await chinaListItem.getByText(/paid in 2024 towards 2024/i).waitFor();
    await chooseRegions(chart, []);
    await prior.click();
    assert.equal(await prior.getAttribute("aria-pressed"), "true");
    await display.getByRole("radio", { name: "Chart" }).locator("..").click();
    await chooseYear(years, initialYear);
    const trend = chart.getByRole("region", {
      name: "Reported assessments and payments over time",
      exact: true,
    });
    const balances = chart.getByRole("region", {
      name: "Reported outstanding assessments",
      exact: true,
    });
    await trend
      .getByText(
        /2024 covers 28 organizations.*PAHO, UN Women, UNITAR.*Excluded.*ICAO, IRMCT/,
      )
      .waitFor();
    await trend
      .getByText(
        /2025 covers 28 organizations.*ITC, UNITAID, UNITAR, UNOPS.*Excluded.*IRMCT/,
      )
      .waitFor();
    const trendBox = await trend.boundingBox(),
      balanceBox = await balances.boundingBox();
    if (!mobile)
      assert.ok(
        Math.abs(trendBox.width - balanceBox.width) < 2 &&
          trendBox.x < balanceBox.x,
      );
    await china.scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => scrollY);
    await china.click();
    const dialog = detailPanel(page);
    const assessment = dialog.getByRole("region", {
      name: "Assessments and payments",
      exact: true,
    });
    await assessment.getByText("By organization", { exact: true }).waitFor();
    const revenue = dialog.getByText("Contributions", { exact: true }).first();
    await revenue.waitFor();
    assert.ok(
      await revenue.evaluate(
        (el) =>
          !!(
            document
              .querySelector(
                '[data-detail-drawer] [aria-label="Assessments and payments"]',
              )
              .compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING
          ),
      ),
    );
    await assertSidebarPosition(page, assessment);
    assert.ok(Math.abs((await page.evaluate(() => scrollY)) - before) < 4);
    assert.equal(
      new URL(page.url()).pathname,
      "/system/contributors/assessments/",
    );
    await chooseYear(panelYearSelector(dialog), "2024");
    const currentPayment = assessment.getByText("Paid in 2024 towards 2024", {
      exact: true,
    });
    await currentPayment.waitFor();
    if (!mobile) {
      await currentPayment.locator("..").focus();
      await page
        .getByRole("tooltip")
        .filter({ hasText: /received in 2024.*same year/ })
        .waitFor();
    }
    await dialog
      .getByRole("button", { name: "Copy link to clipboard", exact: true })
      .click();
    const share = await page.evaluate(() => window.copiedSidebarLink);
    // Copied links carry the year in the query, not in the hash.
    assert.ok(
      share.includes("/system/contributors/assessments/?year=2024#assessment="),
    );
    assert.ok(!new URL(share).hash.includes("%40"));
    await page.goto(share, { waitUntil: "networkidle" });
    await detailPanel(page)
      .getByRole("region", { name: "Assessments and payments", exact: true })
      .getByText("Paid in 2024 towards 2024", { exact: true })
      .waitFor();
    await detailPanel(page)
      .getByRole("button", { name: "Close sidebar", exact: true })
      .click();
    await detailPanel(page).waitFor({ state: "hidden" });
    await byOrganization.locator("..").click();
    await un.scrollIntoViewIfNeeded();
    await un.click();
    await detailPanel(page)
      .getByRole("region", { name: "Assessments and payments", exact: true })
      .getByText("By contributor", { exact: true })
      .waitFor();
    const expenditure = detailPanel(page).getByText("Total expenditure", {
      exact: true,
    });
    await expenditure.waitFor();
    assert.ok(
      await expenditure.evaluate(
        (el) =>
          !!(
            document
              .querySelector(
                '[data-detail-drawer] [aria-label="Assessments and payments"]',
              )
              .compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING
          ),
      ),
    );
    await assertSidebarPosition(
      page,
      detailPanel(page).getByRole("region", {
        name: "Assessments and payments",
        exact: true,
      }),
    );
    assert.equal(await detailPanel(page).count(), 1);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.deepEqual(errors, []);
    await page.close();
  }
  const page = await browser.newPage();
  for (const route of ["contributors", "organizations"]) {
    await page.goto(`${portalUrl}/system/${route}/`, {
      waitUntil: "networkidle",
    });
    assert.equal(
      await page
        .getByRole("heading", {
          name: "Assessed contributions and payments",
          exact: true,
        })
        .count(),
      0,
    );
    assert.equal(
      await page
        .getByRole("heading", {
          name: "Reported outstanding assessments",
          exact: true,
        })
        .count(),
      0,
    );
    if (route === "organizations") {
      assert.equal(
        await page
          .getByText(/Assessed contributions here are revenue recognized/)
          .count(),
        0,
      );
      await page
        .getByRole("radio", { name: "Revenue", exact: true })
        .locator("..")
        .click();
    }
    const note = page.getByText(
      /Assessed contributions here are revenue recognized/,
    );
    await note.waitFor();
    if (route === "contributors") {
      assert.equal(
        await page
          .getByRole("heading", {
            name: "Explore trends about contributions",
            exact: true,
          })
          .count(),
        0,
      );
      await page.locator("#contributor-trends").scrollIntoViewIfNeeded();
      const heading = page.getByRole("heading", {
        name: "Compare contributors",
        exact: true,
      });
      assert.equal(
        await heading.evaluate((el) => getComputedStyle(el).fontSize),
        "18px",
      );
    }
    assert.equal(
      await note
        .getByRole("link", { name: "Assessed Contributions", exact: true })
        .getAttribute("href"),
      "/system/contributors/assessments/",
    );
    if (route === "organizations") {
      await page
        .getByRole("radio", { name: "Expenditure", exact: true })
        .locator("..")
        .click();
      await note.waitFor({ state: "hidden" });
      await page
        .getByText(/The chart groups organizations using the official/)
        .waitFor();
    }
  }
  await page.goto(
    `${portalUrl}/system/contributors/assessments/?year=2024#assessment=C01%3ACN`,
    { waitUntil: "networkidle" },
  );
  await detailPanel(page)
    .getByRole("button", { name: /^Show all \d+ entities$/ })
    .click();
  await detailPanel(page)
    .getByRole("button", { name: "UNDP", exact: true })
    .click();
  await page.waitForURL(/\/system\/organizations\/\?year=2024#entity=UNDP$/);
  const recipient = detailPanel(page);
  await recipient.getByRole("heading", { name: "UNDP", exact: true }).waitFor();
  assert.equal(await selectedYearLabel(panelYearSelector(recipient)), "2024");
  await page.goto(`${portalUrl}/`, { waitUntil: "networkidle" });
  assert.equal(
    await page.locator('a[href="/system/contributors/assessments/"]').count(),
    0,
    "The homepage lists main tabs only",
  );
  await page.locator('a[href="/system/contributors/"]').waitFor();
  assert.equal(
    await page
      .locator("[data-page-references] + section")
      .getByRole("heading", { name: "More UN resources", exact: true })
      .count(),
    1,
    "About the data appears before More UN resources",
  );
  console.log(
    "Assessed Contributions: contributor subtabs, layout, contextual combined sidebars, year-specific share links, preserved scroll, mobile fit and links from revenue pages passed.",
  );
} finally {
  await browser.close();
}
