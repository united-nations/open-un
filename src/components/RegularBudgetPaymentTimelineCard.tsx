"use client";
import { ChartYearSelector } from "@/components/ChartYearSelector";
import { ChartHeading } from "@/components/ContentHeading";
import { DelayedChartLoading } from "@/components/DelayedChartLoading";

import { BinaryToggle } from "@un-eosg/ui/components/binary-toggle";
import { useEffect, useState } from "react";
import { RegularBudgetPaymentTimeline } from "@/components/RegularBudgetPaymentTimeline";
import { YearNotice } from "@/components/YearNotice";
import { loadYearData } from "@/lib/data";
import { useGlobalYear } from "@/lib/globalYear";
import { useYearRanges } from "@/lib/useYearRanges";
import type { RegularBudgetContributorsData } from "@/types";

export function RegularBudgetPaymentTimelineCard({
  headingLevel = "h2",
}: {
  headingLevel?: "h2" | "h3";
}) {
  const [measure, setMeasure] = useState("amount");
  const range = useYearRanges().regularBudgetContributors;
  // The chart follows the global year, like the page.
  const selectedYear = useGlobalYear();
  const hasYear = range.years.includes(selectedYear);
  const [loaded, setLoaded] = useState<RegularBudgetContributorsData | null>(
    null,
  );
  const [failure, setFailure] = useState<{
    year: number;
    message: string;
  } | null>(null);
  const data = loaded?.meta.year === selectedYear ? loaded : null;
  const error = failure?.year === selectedYear ? failure.message : null;
  const loading = hasYear && data === null && error === null;

  useEffect(() => {
    // A year without a file shows a notice instead; nothing to load.
    if (!hasYear) return;
    let active = true;
    loadYearData<RegularBudgetContributorsData>(
      "regular-budget-contributors",
      selectedYear,
    )
      .then((payload) => {
        if (active) setLoaded(payload);
      })
      .catch((reason: unknown) => {
        if (active)
          setFailure({
            year: selectedYear,
            message:
              reason instanceof Error
                ? reason.message
                : `Failed to load the payment status for ${selectedYear}.`,
          });
      });
    return () => {
      active = false;
    };
  }, [selectedYear, hasYear]);

  return (
    <section className="relative min-w-0 lg:row-span-4 lg:grid lg:grid-rows-subgrid">
      <DelayedChartLoading pending={loading} requestKey={selectedYear} />
      <div className="contents">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <ChartHeading as={headingLevel}>
            Payment status within the year
          </ChartHeading>
        </div>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          {loaded && (
            <BinaryToggle
              variant="segmented"
              label="Paid-in-full measure"
              options={[
                { value: "amount", label: "Assessments paid in full" },
                { value: "count", label: "Member States paid in full" },
              ]}
              value={measure}
              onValueChange={setMeasure}
            />
          )}
          <ChartYearSelector />
        </div>
        {/* Keeps the rows aligned with the payment-status card beside it:
            its status pills sit here, directly above its chart. */}
        <div aria-hidden="true" />
      </div>
      <div>
        {data && (
          <RegularBudgetPaymentTimeline
            data={data}
            measure={measure === "count" ? "count" : "amount"}
          />
        )}
        {loading && (
          <div className="flex h-80 items-center justify-center text-sm text-gray-500">
            Loading payment status…
          </div>
        )}
        {!hasYear && (
          <YearNotice
            year={selectedYear}
            years={range.years}
            what="Payment status data"
          />
        )}
        {error && (
          <div
            role="alert"
            className="flex h-80 items-center justify-center text-sm text-red-700"
          >
            {error}
          </div>
        )}
      </div>
    </section>
  );
}
