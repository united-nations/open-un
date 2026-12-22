// While a side panel is open, the whole page is dimmed except the selected
// item of its chart. The sticky bars keep a solid background, so the chart
// does not show through.
// Arguments, if any, limit the run to the paths that contain one of them.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { browserOptions, portalUrl } from "./helpers.mjs";

/** Page with an open panel, the rows of tabs, and the owner where it is named. */
const PANELS = [
  ["/system/organizations/#entity=UNICEF", 1],
  ["/system/contributors/#donor=Germany", 2],
  [
    "/system/contributors/assessments/#assessment=C01:FR",
    2,
    "ceb-assessments-chart",
  ],
  [
    "/system/contributors/assessments/#entity=WHO@outstanding",
    2,
    "ceb-assessments-outstanding-chart",
  ],
  ["/system/locations/#country=KEN", 1],
  ["/system/functions/#function=humanitarian", 1, "functions-chart"],
  ["/system/functions/#entity=WFP", 1, "functions-chart"],
  ["/system/goals/#sdg=3", 1],
  ["/system/pooled-funds/#mptf-fund=2DT00", 1, "mptf-funds-chart"],
  ["/system/pooled-funds/#ocha-fund=cbpf-afghanistan", 1, "ocha-funds-chart"],
  ["/secretariat/#secretariat-entity=OCHA", 1],
  ["/secretariat/programme-budget/#regular-budget=section-2", 2],
  [
    "/secretariat/trust-funds/#trust-fund=trust-fund-entity%3AOCHA%3Afund%3ADDN",
    2,
  ],
  ["/secretariat/peacekeeping-budget/#pko-mission=UNMISS", 2],
  [
    "/secretariat/peacekeeping-budget/contributors/#peacekeeping-contributor=France",
    2,
  ],
  [
    "/secretariat/programme-budget/contributors/#regular-budget-contributor=France",
    2,
    "regular-budget-contributors-chart",
  ],
  ["/secretariat/trust-funds/contributors/#trust-fund-contributor=Germany", 2],
].filter(
  ([path]) =>
    process.argv.length < 3 ||
    process.argv.slice(2).some((part) => path.includes(part)),
);
assert.ok(PANELS.length, "No panel matches the arguments.");
/** The chart draws no tile for these: a function, and a fund without data. */
const WITHOUT_MARK = ["#function=", "#mptf-fund="];
const DIM = 0.35;

/** What the reader sees: the opacity and background of each part. */
const readState = (page) =>
  page.evaluate(() => {
    const opacity = (element) => {
      let value = 1;
      for (let node = element; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        // An element without a box does not apply its opacity.
        if (style.display !== "contents") value *= Number(style.opacity);
      }
      return Math.round(value * 100) / 100;
    };
    const bars = [
      document.querySelector("[data-site-header] > header"),
      ...document.querySelectorAll(".section-subnav"),
    ];
    const probe = document.body.appendChild(document.createElement("div"));
    probe.style.background = "var(--background)";
    const solid = getComputedStyle(probe).backgroundColor;
    probe.remove();
    // The tiles, the map drawing and the open row; the charts fade the tiles
    // and bubbles that are not selected.
    const MARKS =
      '[data-treemap-tile], [data-goal-tile], [data-focus-map] svg, [data-map-overlay-point], [data-ranked-list-item][aria-current="true"], [data-list-row][aria-current="true"]';
    const source = document.querySelector("[data-panel-focus-source]");
    return {
      bars: bars.map((bar) => opacity(bar)),
      solid: bars.map((bar) => getComputedStyle(bar).backgroundColor === solid),
      links: bars.map((bar) => opacity(bar.querySelector("nav a, nav button"))),
      title: opacity(document.querySelector("h1")),
      footer: opacity([...document.querySelectorAll("footer")].at(-1)),
      source: source && opacity(source),
      owner: source?.id,
      // The open item: its tile or row, or the map, which fades the others.
      open: [...(source?.querySelectorAll(MARKS) ?? [])].filter(
        (mark) =>
          (mark.matches('[aria-current="true"]') ||
            mark.matches("[data-focus-map] svg:not(button *)")) &&
          mark.getClientRects().length > 0,
      ).length,
      dimmedOpen: [
        ...(source?.querySelectorAll('[aria-current="true"]') ?? []),
      ].filter((mark) => mark.matches(MARKS) && opacity(mark) < 1).length,
      // Tiles of other items with a full-colour fill.
      brightTiles: [
        ...(source?.querySelectorAll(
          ":is([data-treemap-tile], [data-goal-tile]):not([aria-current]) > span:first-child",
        ) ?? []),
      ].filter((fill) => opacity(fill) > 0.5).length,
      // Text in the chart, outside its marks, that is not dimmed.
      bright: [...(source?.querySelectorAll("*") ?? [])]
        .filter(
          (element) =>
            !element.closest(MARKS) &&
            [...element.childNodes].some(
              (node) => node.nodeType === 3 && node.data.trim(),
            ) &&
            element.getClientRects().length > 0 &&
            opacity(element) > 0.36,
        )
        .map((element) => element.textContent.trim().slice(0, 40)),
      otherCharts: [...document.querySelectorAll('main [id$="-chart"]')]
        .filter((chart) => chart !== source && !source?.contains(chart))
        .map((chart) => opacity(chart)),
    };
  });

const all = (values, expected) => values.every((value) => value === expected);
const dimmed = (state) =>
  // Without a mark for the open item, the whole chart is dimmed.
  state.source === (state.open ? 1 : DIM) &&
  state.dimmedOpen === 0 &&
  state.brightTiles === 0 &&
  state.bright.length === 0 &&
  all(state.bars, 1) &&
  all(state.solid, true) &&
  all([...state.links, ...state.otherCharts, state.title, state.footer], DIM);
const restored = (state) =>
  state.source === null && all([...state.links, state.title, state.footer], 1);

/** Waits for the fade to end, then checks the state. */
async function expectState(page, check, message) {
  const end = Date.now() + 3000;
  let state = await readState(page);
  while (!check(state) && Date.now() < end) {
    await page.waitForTimeout(100);
    state = await readState(page);
  }
  assert.ok(check(state), `${message}: ${JSON.stringify(state)}`);
}

const browser = await chromium.launch(browserOptions);
try {
  for (const [path, tabRows, owner] of PANELS) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
    });
    await page.goto(portalUrl + path, { waitUntil: "domcontentloaded" });
    await page
      .waitForSelector("[data-detail-drawer]", {
        state: "attached",
        timeout: 30000,
      })
      .catch((cause) => {
        throw new Error(`No panel opened: ${path}`, { cause });
      });
    await expectState(page, dimmed, path);
    const state = await readState(page);
    assert.equal(state.bars.length, 1 + tabRows, `rows of tabs: ${path}`);
    assert.equal(
      state.open > 0,
      !WITHOUT_MARK.some((part) => path.includes(part)),
      `open item in the chart: ${path}`,
    );
    if (owner) assert.equal(state.owner, owner, `owner chart: ${path}`);

    // The list keeps only the open row, when it shows that row.
    const list = page
      .locator("[data-panel-focus-source]")
      .getByRole("radio", { name: "List", exact: true });
    if (path.includes("donor=Germany") || path.includes("country=KEN")) {
      await list.first().locator("..").click();
      await page.waitForSelector(
        '[data-ranked-list-item][aria-current="true"]',
      );
      await expectState(page, dimmed, `list view: ${path}`);
      // Escape belongs to a text field, but not to a view switch.
      const find = page
        .locator("[data-panel-focus-source]")
        .locator('input[type="search"], input[type="text"]')
        .first();
      await find.click();
      await page.keyboard.press("Escape");
      await page.waitForTimeout(500);
      await expectState(page, dimmed, `Escape in the find field: ${path}`);
      await list.first().locator("..").click();
      // While the switch's tooltip is on the page, Escape closes only that.
      await page.waitForTimeout(300);
      await page.waitForSelector('[role="tooltip"]', { state: "detached" });
      await page.keyboard.press("Escape");
      await expectState(page, restored, `Escape on the view switch: ${path}`);
    }

    if (path.includes("regular-budget-contributor=")) {
      // A panel belongs to the chart that it was opened from.
      const chart = page.locator("#regular-budget-outstanding-chart");
      await chart.locator("[data-treemap-tile]").first().click();
      await expectState(
        page,
        (next) =>
          dimmed(next) && next.owner === "regular-budget-outstanding-chart",
        "opened from the outstanding balances",
      );
    }

    if (path.startsWith("/system/goals/")) {
      // An open header menu is readable: it is inside the header.
      const menu = page.locator("[data-site-header] nav button").first();
      await menu.click();
      await expectState(
        page,
        (state) => state.links[0] === 1,
        "header menu open",
      );
      await menu.click();
      await page.mouse.move(400, 700);
      await expectState(page, dimmed, "header menu closed");
      await page.keyboard.press("Escape");
      await expectState(page, restored, "closed with Escape");
      await page.goto(portalUrl + path.replace("sdg=3", "sdg=4"), {
        waitUntil: "domcontentloaded",
      });
      await page.waitForSelector("[data-detail-drawer]", {
        state: "attached",
        timeout: 30000,
      });
      await expectState(page, dimmed, "opened again");
      await page.locator("h1").click();
      await expectState(page, restored, "closed with a click outside");
      // Narrow screens: the panel is a modal with its own backdrop.
      await page.setViewportSize({ width: 900, height: 900 });
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.goto(portalUrl + path, { waitUntil: "domcontentloaded" });
      await page.waitForSelector("[data-detail-drawer]", {
        state: "attached",
        timeout: 30000,
      });
      const narrow = await readState(page);
      assert.ok(
        narrow.source === null && all([narrow.title, narrow.footer], 1),
        `no dim on narrow screens: ${JSON.stringify(narrow)}`,
      );
    }
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(`Panel focus: ${PANELS.length} panels checked.`);
