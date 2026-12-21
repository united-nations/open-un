"use client";

import { usePathname } from "next/navigation";
import { FinancialFlowColumnSelect } from "@/components/FinancialFlowColumnSelect";
import {
  BUDGET_STAGES,
  STAGE_LABELS,
  cycleLabel,
  cycleMonths,
  setGlobalYear,
  useBudgetStage,
  useGlobalYear,
} from "@/lib/globalYear";
import { pageYears, stageYears, type YearKind } from "@/lib/pageYears";

/** The label of a calendar year on a page of this kind. */
export function yearLabel(year: number, kind: YearKind): string {
  return kind === "peacekeeping" ? cycleLabel(year) : String(year);
}

/**
 * The year control in the header of each year-specific chart: the same
 * bordered dropdown pill as the other header choices, without a label. All charts of
 * a page show the page year, so every copy of this control changes all of
 * them. It lists the years of the current page, newest first. A selected
 * year without data on this page stays in the list, marked and not
 * selectable.
 */
export function ChartYearSelector() {
  const page = pageYears(usePathname());
  const year = useGlobalYear();
  const stage = useBudgetStage();
  if (!page) return null;
  const withData = stageYears(page, stage);
  const listed = [...new Set([...page.years, year])].sort((a, b) => b - a);
  const options = listed.map((item) => {
    const missing = !page.years.includes(item);
    // Budget pages: a year with other stages only stays selectable.
    const otherStages =
      !missing && !withData.includes(item) && page.stages
        ? BUDGET_STAGES.filter((other) => page.stages![other].includes(item))
            .map((other) => STAGE_LABELS[other])
            .join(", ")
        : "";
    const descriptions = [
      page.kind === "peacekeeping" ? cycleMonths(item) : "",
      otherStages ? `${otherStages} only` : "",
    ].filter(Boolean);
    return {
      value: String(item),
      label: `${yearLabel(item, page.kind)}${missing ? " · no data" : ""}`,
      description: descriptions.join(" · ") || undefined,
      disabled: missing && item !== year,
    };
  });
  const name = page.kind === "peacekeeping" ? "Financial year" : "Year";
  // No visible label: the year in the pill speaks for itself, and the
  // header controls stay quiet. The accessible name says what it is.
  return (
    <div className="shrink-0">
      <FinancialFlowColumnSelect
        compact
        label={`${name}: ${yearLabel(year, page.kind)}`}
        value={String(year)}
        options={options}
        onChange={(value) => setGlobalYear(Number(value))}
        contentClassName="min-w-28"
      />
    </div>
  );
}
