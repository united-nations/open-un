/**
 * The year of the current page. The year is in the URL as `?year=YYYY`;
 * without it, each page opens on its own latest year (budget pages: the
 * latest year of the stage). Links between pages do not carry the year, but
 * `?year=` in a shared link still selects it. Off data pages, the year is
 * DEFAULT_YEAR. Budget pages also have `?stage=` (default: expenditure).
 *
 * Peacekeeping data runs from July to June. A calendar year selects the cycle
 * that ends in that year (2025 → 2024/25), as in the Secretary-General's
 * annual report and in CEB. Peacekeeping datasets are keyed by the first
 * year of the cycle, so their key is the calendar year minus one.
 */
import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { withoutPanelMarker } from "@/lib/panelHistory";
import { defaultPageYear, pageYears } from "@/lib/pageYears";
import { DEFAULT_YEAR, YEAR_PARAM } from "@/lib/yearParam";

export { DEFAULT_YEAR };
export const STAGE_PARAM = "stage";
export const BUDGET_STAGES = ["expenditure", "approved", "proposed"] as const;
export type BudgetStage = (typeof BUDGET_STAGES)[number];
export const DEFAULT_STAGE: BudgetStage = "expenditure";
export const STAGE_LABELS: Record<BudgetStage, string> = {
  expenditure: "Expenditure",
  approved: "Approved",
  proposed: "Proposed",
};

const CHANGE_EVENT = "globalyearchange";

function subscribe(callback: () => void) {
  window.addEventListener("popstate", callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("popstate", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

/** The `?year=` in a search string; null when absent or not a year. */
export function yearParamInSearch(search: string): number | null {
  const value = new URLSearchParams(search).get(YEAR_PARAM);
  return value && /^\d{4}$/.test(value) ? Number(value) : null;
}

/** The stage in a search string; DEFAULT_STAGE when absent or unknown. */
export function stageInSearch(search: string): BudgetStage {
  const value = new URLSearchParams(search).get(STAGE_PARAM);
  return BUDGET_STAGES.find((stage) => stage === value) ?? DEFAULT_STAGE;
}

/**
 * The year of a page: `?year=` when the search has one, else the latest
 * year of the page (budget pages: of the stage in the search). `route` is
 * the app route, without the base path.
 */
export function yearOfPage(route: string, search: string): number {
  return (
    yearParamInSearch(search) ??
    defaultPageYear(pageYears(route), stageInSearch(search))
  );
}

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

/** The app route of the window location (without the base path). */
export function currentRoute(): string {
  const { pathname } = window.location;
  return (
    (basePath && pathname.startsWith(basePath)
      ? pathname.slice(basePath.length)
      : pathname) || "/"
  );
}

/** The year of the page in the window. */
export function currentPageYear(): number {
  return yearOfPage(currentRoute(), window.location.search);
}

const readYearParam = () => yearParamInSearch(window.location.search);
const readStage = () => stageInSearch(window.location.search);

/**
 * The selected calendar year: `?year=`, else the latest year of the current
 * page (and stage). The static HTML of each route is built with the route's
 * latest year of the default stage, so hydration matches.
 */
export function useGlobalYear(): number {
  const route = usePathname() ?? "/";
  const stage = useBudgetStage();
  const param = useSyncExternalStore(subscribe, readYearParam, () => null);
  return param ?? defaultPageYear(pageYears(route), stage);
}

/** The selected budget stage. */
export function useBudgetStage(): BudgetStage {
  return useSyncExternalStore(subscribe, readStage, () => DEFAULT_STAGE);
}

function writeParams(
  values: Record<string, string>,
  history: "push" | "replace",
) {
  const url = new URL(window.location.href);
  const entries = Object.entries(values);
  if (entries.every(([key, value]) => url.searchParams.get(key) === value))
    return;
  for (const [key, value] of entries) url.searchParams.set(key, value);
  // A new entry is not the entry that opened a panel: drop the panel marker,
  // so the close button closes the panel (replace) and Back undoes the year.
  // A replaced entry keeps its state, marker included.
  if (history === "push")
    window.history.pushState(withoutPanelMarker(window.history.state), "", url);
  else window.history.replaceState(window.history.state, "", url);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function readCarried(): string {
  const current = new URLSearchParams(window.location.search);
  const carried = new URLSearchParams();
  // The year the page shows, set by the reader or not: the next page may
  // open on another latest year.
  carried.set(YEAR_PARAM, String(currentPageYear()));
  const stage = current.get(STAGE_PARAM);
  if (stage !== null) carried.set(STAGE_PARAM, stage);
  return `?${carried}`;
}

/**
 * `?year=…` (the year the page shows) and `?stage=…` (as the reader set it),
 * for links from a side panel to a panel on another page, so that the panel
 * keeps the year it showed. Tab and page links do not carry them: each page
 * opens on its own latest year.
 */
export function useCarriedQuery(): string {
  return useSyncExternalStore(subscribe, readCarried, () => "");
}

/** A year the reader chose: a new history entry. */
export function setGlobalYear(
  year: number,
  history: "push" | "replace" = "push",
) {
  writeParams({ [YEAR_PARAM]: String(year) }, history);
}

export function setBudgetStage(
  stage: BudgetStage,
  history: "push" | "replace" = "push",
) {
  writeParams({ [STAGE_PARAM]: stage }, history);
}

/** A stage in a given year (one history entry), e.g. from a stage notice. */
export function setBudgetStageAndYear(
  stage: BudgetStage,
  year: number,
  history: "push" | "replace" = "push",
) {
  writeParams({ [STAGE_PARAM]: stage, [YEAR_PARAM]: String(year) }, history);
}

export {
  cycleLabel,
  cycleMonths,
  peacekeepingCalendarYear,
  peacekeepingKey,
} from "@/lib/fiscalYears";

/** Years with data, nearest to `year` first (newer first on a tie). */
export function nearestYears(
  years: readonly number[],
  year: number,
  count = 2,
): number[] {
  return [...years]
    .sort((a, b) => Math.abs(a - year) - Math.abs(b - year) || b - a)
    .slice(0, count);
}
