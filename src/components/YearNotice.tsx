"use client";

import { yearLabel } from "@/components/ChartYearSelector";
import { setGlobalYear } from "@/lib/globalYear";
import type { YearKind } from "@/lib/pageYears";

/** "2018–2025", or a list when the years have gaps. */
function describeYears(years: readonly number[], kind: YearKind): string {
  const sorted = [...years].sort((a, b) => a - b);
  const label = (year: number) => yearLabel(year, kind);
  const continuous = sorted.every(
    (year, index) => index === 0 || year === sorted[index - 1] + 1,
  );
  if (sorted.length === 1) return label(sorted[0]);
  return continuous
    ? `${label(sorted[0])}–${label(sorted.at(-1)!)}`
    : sorted.map(label).join(", ");
}

/** The nearest year with data and the latest year, nearest first. */
function suggestions(years: readonly number[], year: number): number[] {
  const nearest = [...years].sort(
    (a, b) => Math.abs(a - year) - Math.abs(b - year) || b - a,
  )[0];
  const latest = Math.max(...years);
  return [...new Set([nearest, latest])];
}

/**
 * In place of a chart when the selected year has no data. It names the
 * years with data and offers the nearest and the latest of them. It never
 * changes the year by itself.
 */
export function YearNotice({
  year,
  years,
  kind = "calendar",
  what,
}: {
  year: number;
  years: readonly number[];
  kind?: YearKind;
  /** What has no data, e.g. "Goals data" or "Staff data". */
  what: string;
}) {
  if (years.length === 0) throw new Error(`YearNotice: no years with ${what}`);
  return (
    <div
      role="status"
      className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700"
    >
      <p>
        {what} is not available for {yearLabel(year, kind)}. It is available for{" "}
        {describeYears(years, kind)}.
      </p>
      <p className="mt-2 flex flex-wrap gap-2">
        {suggestions(years, year).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setGlobalYear(item)}
            className="rounded-full bg-white px-3 py-1 font-medium text-un-blue-text ring-1 ring-gray-300 hover:ring-un-blue focus-visible:outline-2 focus-visible:outline-un-blue"
          >
            Show {yearLabel(item, kind)}
          </button>
        ))}
      </p>
    </div>
  );
}
