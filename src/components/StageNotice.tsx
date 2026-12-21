"use client";

import { yearLabel } from "@/components/ChartYearSelector";
import {
  BUDGET_STAGES,
  STAGE_LABELS,
  nearestYears,
  setBudgetStageAndYear,
  setGlobalYear,
  type BudgetStage,
} from "@/lib/globalYear";
import type { YearKind } from "@/lib/pageYears";
import type { ReactNode } from "react";

const BUTTON_CLASS =
  "rounded-full bg-white px-3 py-1 font-medium text-un-blue-text ring-1 ring-gray-300 hover:ring-un-blue focus-visible:outline-2 focus-visible:outline-un-blue";

/** One labelled row of buttons; nothing when it has no buttons. */
function OptionRow({
  label,
  children,
}: {
  label: string;
  children: readonly ReactNode[];
}) {
  if (children.length === 0) return null;
  return (
    <p className="mt-2 flex flex-wrap items-center gap-2">
      <span className="text-gray-600">{label}</span>
      {children}
    </p>
  );
}

/**
 * In place of a budget chart when the selected stage has no figures for the
 * selected year. Row 1 offers the other stages of this year, row 2 the same
 * stage at the nearest years. It never changes the stage or the year by
 * itself.
 */
export function StageNotice({
  year,
  stage,
  stages,
  kind = "calendar",
}: {
  /** Calendar year (peacekeeping: the year in which the cycle ends). */
  year: number;
  stage: BudgetStage;
  /** Calendar years with figures, per stage. */
  stages: Record<BudgetStage, readonly number[]>;
  kind?: YearKind;
}) {
  const years = stages[stage];
  if (years.length === 0)
    throw new Error(`StageNotice: no years with ${stage} figures`);
  const label = yearLabel(year, kind);
  const otherStages = BUDGET_STAGES.filter(
    (other) => other !== stage && stages[other].includes(year),
  );
  const message =
    year > Math.max(...years)
      ? `${STAGE_LABELS[stage]} figures for ${label} are not yet published.`
      : `No ${STAGE_LABELS[stage]} figures for ${label}.`;
  return (
    <div
      role="status"
      className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700"
    >
      <p>{message}</p>
      <OptionRow label={`Other figures for ${label}:`}>
        {otherStages.map((other) => (
          <button
            key={other}
            type="button"
            // The year stays when the stage changes.
            onClick={() => setBudgetStageAndYear(other, year)}
            className={BUTTON_CLASS}
          >
            {STAGE_LABELS[other]}
          </button>
        ))}
      </OptionRow>
      <OptionRow label={`${STAGE_LABELS[stage]} in other years:`}>
        {nearestYears(years, year).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setGlobalYear(item)}
            className={BUTTON_CLASS}
          >
            {yearLabel(item, kind)}
          </button>
        ))}
      </OptionRow>
    </div>
  );
}
