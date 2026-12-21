"use client";
import { usePathname } from "next/navigation";
import { useState, type SyntheticEvent } from "react";
import { setGlobalYear, useGlobalYear } from "@/lib/globalYear";
import { pageYears } from "@/lib/pageYears";

const CALENDAR_YEAR = /^\d{4}$/;
// A July–June cycle such as "2024/25": the page year is the year it ends.
const CYCLE = /^(\d{4})\/(\d{2})$/;

/** The page year of an x value, or null if it is not a year. */
function pageYear(label: string): number | null {
  if (CALENDAR_YEAR.test(label)) return Number(label);
  const cycle = CYCLE.exec(label);
  return cycle ? Number(cycle[1]) + 1 : null;
}

/** A tap on a touch screen, where the same tap also shows the tooltip. */
function isTap(event: SyntheticEvent | undefined): boolean {
  const native = event?.nativeEvent;
  if (typeof PointerEvent !== "undefined" && native instanceof PointerEvent)
    return native.pointerType === "touch";
  return window.matchMedia("(hover: none)").matches;
}

/**
 * Year selection from a trend chart in a side panel: a click on a year (the
 * x value under the pointer) makes it the year of the panel and the page, as
 * the panel year selector does. Trend charts on the page do not use it. On touch screens a tap shows the tooltip first, and a
 * second tap on the same year selects it, so that reading a value does not
 * change the page. Calendar years and July–June cycles count; other x values
 * and years that the page does not have are left alone.
 */
export function useTrendYearSelect(
  enabled: boolean,
  years: readonly (string | number | null)[],
) {
  const globalYear = useGlobalYear();
  // The year of the last tap on a touch screen, waiting for a second tap.
  const [tapped, setTapped] = useState<string | null>(null);
  const page = pageYears(usePathname());
  const selectable = (label: string) => {
    const year = pageYear(label);
    return year !== null && (!page || page.years.includes(year)) ? year : null;
  };
  const labels = years
    .map((year) => String(year ?? ""))
    .filter((label) => pageYear(label) !== null);
  const active = enabled && labels.some((label) => selectable(label) !== null);
  const selected = active
    ? labels.find((label) => pageYear(label) === globalYear)
    : undefined;
  return {
    selected,
    className: active ? "cursor-pointer" : undefined,
    onClick: active
      ? (
          state: { activeLabel?: string | number } | null,
          event?: SyntheticEvent,
        ) => {
          const label = String(state?.activeLabel ?? "");
          const year = selectable(label);
          if (year === null || year === globalYear) return;
          if (isTap(event) && tapped !== label) {
            setTapped(label);
            return;
          }
          setTapped(null);
          setGlobalYear(year);
        }
      : undefined,
    // A tooltip that closed (the pointer or a touch left the chart) ends
    // the wait for a second tap.
    onMouseLeave: () => setTapped(null),
    hint: (label: string) =>
      active && selectable(label) !== null && label !== selected
        ? tapped === label
          ? `Tap again to show ${label} on this page`
          : `Click to show ${label} on this page`
        : undefined,
  };
}
