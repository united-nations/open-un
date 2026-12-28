/**
 * The calendar years that each data page has. The year control of each
 * chart lists these years; a page opens on its latest year and shows a
 * notice for any other year. Peacekeeping datasets are converted from their
 * cycle key to the calendar year in which the cycle ends.
 */
import manifest from "../../public/data/manifest.json";
import type { BudgetStage } from "@/lib/globalYear";
import { DEFAULT_YEAR } from "@/lib/yearParam";
import { peacekeepingCalendarYear } from "@/lib/fiscalYears";
import { CEB_ASSESSMENT_DETAIL_YEARS } from "@/lib/cebAssessments";

export type YearKind = "calendar" | "peacekeeping";

export interface PageYears {
  years: number[];
  kind: YearKind;
  /** Budget pages: the years of each stage. `years` is their union. */
  stages?: Record<BudgetStage, number[]>;
}

const union = (...lists: readonly (readonly number[])[]) =>
  [...new Set(lists.flat())].sort((a, b) => a - b);

const toCalendar = (keys: readonly number[]) =>
  keys.map(peacekeepingCalendarYear);

function calendar(...lists: readonly (readonly number[])[]): PageYears {
  return { years: union(...lists), kind: "calendar" };
}

function budget(
  kind: YearKind,
  stages: Record<BudgetStage, number[]>,
): PageYears {
  return {
    years: union(stages.expenditure, stages.approved, stages.proposed),
    kind,
    stages,
  };
}

const organizations = calendar(
  manifest.entitySpending.years,
  manifest.entityRevenue.years,
);

const PAGE_YEARS: Record<string, PageYears> = {
  "/system": organizations,
  "/system/organizations": organizations,
  "/system/contributors": calendar(manifest.donors.years),
  "/system/contributors/assessments": calendar(
    manifest.cebAssessments.years.filter((year) =>
      CEB_ASSESSMENT_DETAIL_YEARS.includes(year),
    ),
  ),
  "/system/locations": calendar(
    manifest.countryExpenses.years,
    manifest.geographicExpenses.years,
  ),
  "/system/functions": calendar(manifest.entitySpending.years),
  "/system/goals": calendar(manifest.sdgExpenses.years),
  "/system/pooled-funds": calendar(
    manifest.pooledFunds.years,
    manifest.ochaFunds.years,
  ),
  "/system/activities": calendar(
    // Absent where the activities flag is off: dropped at build.
    (manifest as Partial<typeof manifest>).iatiActivities?.years ?? [],
  ),
  "/secretariat": calendar(manifest.secretariatOverview.years),
  "/secretariat/programme-budget": budget("calendar", {
    expenditure: manifest.budgetPpb.years,
    approved: manifest.budgetPpbApproved.years,
    proposed: manifest.budgetPpbProposed.years,
  }),
  "/secretariat/programme-budget/contributors": calendar(
    manifest.regularBudgetContributors.years,
  ),
  "/secretariat/peacekeeping-budget": budget("peacekeeping", {
    expenditure: toCalendar(manifest.budgetPko.years),
    approved: toCalendar(manifest.budgetPkoApproved.years),
    proposed: toCalendar(manifest.budgetPkoProposed.years),
  }),
  "/secretariat/peacekeeping-budget/contributors": {
    years: toCalendar(manifest.peacekeepingContributors.years),
    kind: "peacekeeping",
  },
  "/secretariat/peacekeeping-budget/peace-operations": calendar(
    manifest.secretariatOverview.years,
  ),
  "/secretariat/trust-funds": calendar(manifest.budgetTrustFunds.years),
  "/secretariat/trust-funds/contributors": calendar(
    manifest.trustFundContributors.years,
  ),
};

/** The years of a route (pathname without a trailing slash); undefined off data pages. */
export function pageYears(pathname: string): PageYears | undefined {
  return PAGE_YEARS[pathname.replace(/\/+$/, "") || "/"];
}

/** The years of a budget page for one stage, or all its years. */
export function stageYears(page: PageYears, stage: BudgetStage): number[] {
  return page.stages?.[stage] ?? page.years;
}

/**
 * The year in which a page opens without `?year=`: the latest year of the
 * page (budget pages: the latest year of the stage). Off data pages, and on
 * a page without years, DEFAULT_YEAR.
 */
export function defaultPageYear(
  page: PageYears | undefined,
  stage: BudgetStage,
): number {
  if (!page) return DEFAULT_YEAR;
  const years = stageYears(page, stage);
  const list = years.length ? years : page.years;
  return list.length ? Math.max(...list) : DEFAULT_YEAR;
}

const STAGE_ORDER: readonly BudgetStage[] = [
  "expenditure",
  "approved",
  "proposed",
];

/**
 * The stage in which a budget page opens a year: the reader's stage where it
 * has the year, else the first stage that has it (F5: 2026 has no
 * expenditure, so it opens approved; 2027 opens proposed).
 */
export function stageForYear(
  page: PageYears,
  stage: BudgetStage,
  year: number,
): BudgetStage {
  if (!page.stages || stageYears(page, stage).includes(year)) return stage;
  return (
    STAGE_ORDER.find((item) => stageYears(page, item).includes(year)) ?? stage
  );
}
