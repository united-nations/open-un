// While a side panel is open, everything except its chart is dimmed. The
// sticky bars keep a solid background, so the chart does not show through.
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
    const source = document.querySelector("[data-panel-focus-source]");
    return {
      bars: bars.map((bar) => opacity(bar)),
      solid: bars.map((bar) => getComputedStyle(bar).backgroundColor === solid),
      links: bars.map((bar) => opacity(bar.querySelector("nav a, nav button"))),
      title: opacity(document.querySelector("h1")),
      footer: opacity([...document.querySelectorAll("footer")].at(-1)),
      source: source && opacity(source),
      owner: source?.id,
      otherCharts: [...document.querySelectorAll('main [id$="-chart"]')]
        .filter((chart) => chart !== source && !source?.contains(chart))
        .map((chart) => opacity(chart)),
    };
  });

const all = (values, expected) => values.every((value) => value === expected);
const dimmed = (state) =>
  state.source === 1 &&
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
    if (owner) assert.equal(state.owner, owner, `owner chart: ${path}`);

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
