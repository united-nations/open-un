import fs from "node:fs";
fs.mkdirSync("audits/browser", { recursive: true });
const settings = {
  portalUrl: process.env.PORTAL_URL || "http://127.0.0.1:8766",
  browserOptions: {
    headless: true,
    ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH }
      : {}),
  },
};

export const { portalUrl, browserOptions } = settings;

/**
 * The year control in the header of a chart (the first on the page). All
 * charts of a page show the page year, so any copy changes all of them.
 */
export function yearSelector(page) {
  return page.getByRole("button", { name: /^(Financial year|Year): / }).first();
}

/** The year selector of a side panel (it also changes the chart year). */
export function panelYearSelector(scope) {
  return scope.getByRole("button", {
    name: "Year (also changes the chart)",
    exact: true,
  });
}

/** The label that a year selector shows, e.g. "2025" or "2024/25". */
export async function selectedYearLabel(selector) {
  return (await selector.innerText()).trim();
}

/** The `?year=` of the page URL, or null when the URL has none. */
export function urlYear(page) {
  const value = new URL(page.url()).searchParams.get("year");
  return value === null ? null : Number(value);
}

function popoverOf(page) {
  return page.locator("[data-radix-popper-content-wrapper]").last();
}

/**
 * The options of an open year list: menu items (chart year selector, a
 * dropdown menu) or pressed-state buttons (panel year selector).
 */
function yearItems(popover) {
  return popover.locator('[role="menuitemradio"], button[aria-pressed]');
}

/** Labels of the options of a year selector, in list order. */
export async function yearOptions(selector) {
  const page = selector.page();
  await selector.click();
  const popover = popoverOf(page);
  await popover.waitFor();
  const labels = await yearItems(popover).evaluateAll((items) =>
    items.map((item) => {
      const menu = item.getAttribute("role") === "menuitemradio";
      // Menu items: the label is the first line (a description may follow).
      const text = menu
        ? (item.querySelector(".flex-col > span:first-child") ?? item)
        : item.firstElementChild;
      return {
        label: text?.textContent?.trim() ?? "",
        disabled: menu
          ? item.hasAttribute("data-disabled")
          : /** @type {HTMLButtonElement} */ (item).disabled,
        selected: menu
          ? item.getAttribute("aria-checked") === "true"
          : item.getAttribute("aria-pressed") === "true",
      };
    }),
  );
  await page.keyboard.press("Escape");
  await popover.waitFor({ state: "detached" });
  return labels;
}

/**
 * Choose a year in a year selector (global or panel). `label` is the
 * option label, e.g. "2023" or "2022/23". Waits until `?year=` is updated.
 */
export async function chooseYear(selector, label, year = Number(label)) {
  const page = selector.page();
  await selector.click();
  const popover = popoverOf(page);
  await popover.waitFor();
  const text = new RegExp(`^${label.replace("/", "\\/")}$`);
  const option = yearItems(popover).filter({
    has: page.locator(
      ":scope > span:first-child, :scope > .flex-col > span:first-child",
      { hasText: text },
    ),
  });
  // A menu item without a description has the label as its own text.
  const plain = popover
    .locator('[role="menuitemradio"]:not(:has(.flex-col))')
    .filter({ hasText: text });
  await option.or(plain).first().click();
  await popover.waitFor({ state: "detached" });
  await page.waitForFunction(
    (expected) =>
      new URL(window.location.href).searchParams.get("year") ===
      String(expected),
    year,
  );
}

/** Years with data in a year selector, newest first. */
export async function yearsWithData(selector) {
  return (await yearOptions(selector))
    .filter((option) => !option.label.endsWith("· no data"))
    .map((option) => option.label);
}

/** Choose the earliest year with data; returns its label. */
export async function chooseEarliestYear(selector) {
  const label = (await yearsWithData(selector)).at(-1);
  await chooseYear(selector, label);
  return label;
}

/**
 * Detail panels (side panels). From 1024px they are non-modal side panels
 * (role "complementary"); below, modal dialogs. `options` filters by the
 * accessible name, like getByRole.
 */
export function detailPanel(page, options) {
  const panels = page.locator("[data-detail-drawer]");
  if (!options) return panels;
  // By title: below 1024px the modal panel has no dialog role (see report).
  return panels.filter({ has: page.getByRole("heading", options) });
}

/**
 * Select regions in a chart's Region filter (FilterPopover) within `scope`
 * and close it. An empty list clears the filter ("All regions").
 */
export async function chooseRegions(scope, regions) {
  const page = "page" in scope ? scope.page() : scope;
  await scope
    .getByRole("button", { name: /^Region\s*(\(\d+\))?$/ })
    .first()
    .click();
  const list = page.getByRole("listbox").last();
  await list.waitFor();
  if (regions.length === 0) {
    await page
      .getByRole("button", { name: "All regions", exact: true })
      .click();
  } else {
    for (const region of regions) {
      const option = list.getByRole("option", {
        name: new RegExp(`^${region}\\b`),
      });
      if ((await option.getAttribute("aria-selected")) !== "true")
        await option.click();
    }
  }
  // Escape closes only the top layer: a tile tooltip that opened under the
  // pointer closes first, so press it until the list is gone.
  for (let i = 0; i < 5 && (await list.count()); i++) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
  await list.waitFor({ state: "detached" });
}

/**
 * Show every row of a ranked list: open collapsed groups and press
 * "Show more" until no such button is left.
 */
export async function expandRankedList(list) {
  for (let i = 0; i < 100; i++) {
    const collapsed = list
      .locator('[data-ranked-list-group-heading][aria-expanded="false"]')
      .first();
    if (await collapsed.count()) {
      await collapsed.click();
      continue;
    }
    // The "Show more" button can sit just outside the list group.
    const more = list
      .locator(
        "xpath=ancestor-or-self::*[.//button[starts-with(normalize-space(.), 'Show more')]][1]",
      )
      .getByRole("button", { name: /^Show more/ })
      .first();
    if (!(await more.count())) return;
    await more.click();
  }
  throw new Error("expandRankedList: list did not settle");
}
