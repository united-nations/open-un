"use client";

import { usePathname } from "next/navigation";
import {
  FinancialPanelPeriodSelector,
  type FinancialPanelPeriodOption,
} from "@un-eosg/ui/components/financial-panel-parts";
import { YearPickerKeys } from "@/components/YearPickerKeys";
import { yearLabel } from "@/components/ChartYearSelector";
import { cycleMonths, setGlobalYear, useGlobalYear } from "@/lib/globalYear";
import { pageYears, type YearKind } from "@/lib/pageYears";

/**
 * The year control of a side panel. A panel has no year of its own: it shows
 * the page year, and a change here also changes the year of the charts on
 * the page. Years of the panel that the page behind it does not have are
 * marked.
 */
export function PanelYearSelector({
  years,
  kind = "calendar",
}: {
  /** Calendar years with data for this panel (peacekeeping: year the cycle ends). */
  years: readonly number[];
  kind?: YearKind;
}) {
  const year = useGlobalYear();
  const page = pageYears(usePathname());
  const listed = [...new Set([...years, year])].sort((a, b) => b - a);
  const options: FinancialPanelPeriodOption[] = listed.map((item) => {
    const missing = !years.includes(item);
    const notOnPage = !missing && page && !page.years.includes(item);
    const descriptions = [
      kind === "peacekeeping" ? cycleMonths(item) : "",
      notOnPage ? "Not on this page" : "",
    ].filter(Boolean);
    return {
      value: String(item),
      label: `${yearLabel(item, kind)}${missing ? " · no data" : ""}`,
      description: descriptions.join(" · ") || undefined,
      disabled: missing && item !== year,
    };
  });
  return (
    <YearPickerKeys>
      <FinancialPanelPeriodSelector
        label="Year (also changes the chart)"
        options={options}
        selected={String(year)}
        onChange={(value) => setGlobalYear(Number(value))}
        variant="pill"
      />
    </YearPickerKeys>
  );
}
