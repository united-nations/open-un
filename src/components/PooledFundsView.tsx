"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { SegmentedControl } from "@un-eosg/ui/components/segmented-control";
import { ChartHeading, SectionHeading } from "@/components/ContentHeading";
import { YearNotice } from "@/components/YearNotice";
import { PooledFundsTreemap } from "@/components/PooledFundsTreemap";
import { PooledFundsTrendsChart } from "@/components/PooledFundsTrendsChart";
import { PooledFundsSidebar } from "@/components/PooledFundsSidebar";
import { OchaFundsTreemap } from "@/components/OchaFundsTreemap";
import { OchaFundsTrendsChart } from "@/components/OchaFundsTrendsChart";
import { OchaFundsSidebar } from "@/components/OchaFundsSidebar";
import { TREEMAP_ROW_BAND_HEIGHT } from "@/components/charts/treemapSizing";
import { usePooledFunds } from "@/hooks/usePooledFunds";
import { useOchaFunds } from "@/hooks/useOchaFunds";
import {
  useDeepLink,
  clearSidebarHash,
  navigateToSidebar,
} from "@/hooks/useDeepLink";
import { useGlobalYear } from "@/lib/globalYear";
import {
  POOLED_FUND_METRICS,
  POOLED_FUNDS_PAGE_METRICS,
} from "@/lib/pooledFunds";
import { OCHA_METRICS } from "@/lib/ochaFunds";
import {
  fixedPooledFundsScale,
  fixedScalePlotHeight,
  POOLED_FUNDS_MAX_PLOT_HEIGHT,
  SHARED_FUND_COLOR,
} from "@/lib/pooledFundsOverlap";
import type { OchaMetric } from "@/types/ocha";

/** Below the lg breakpoint the columns stack, so the plots are lower. */
const MAX_STACKED_PLOT_HEIGHT = 360;
const WIDE_QUERY = "(min-width: 1024px)";

function useWideLayout() {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(WIDE_QUERY);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(WIDE_QUERY).matches,
    () => true,
  );
}

/**
 * One portfolio. On wide screens the two columns share three grid rows
 * (introduction, treemap, trends). In the trend row the chart sits at the
 * bottom of its cell, so the two plots line up whatever the legend height.
 */
function Column({
  heading,
  treemapId,
  treemap,
  trends,
}: {
  heading: string;
  /** Names the chart that owns the fund panels (see DetailDrawer). */
  treemapId: string;
  treemap: ReactNode;
  trends: ReactNode;
}) {
  return (
    <section className="grid min-w-0 content-start gap-y-6 lg:row-span-3 lg:grid-rows-subgrid">
      <SectionHeading>{heading}</SectionHeading>
      <div id={treemapId} className="min-w-0 space-y-3">
        {treemap}
      </div>
      <div className="flex min-w-0 flex-col gap-3">{trends}</div>
    </section>
  );
}

export function PooledFundsView({
  sharedFunds,
}: {
  /** MPTF fund code to OCHA fund id, for the funds both sources report. */
  sharedFunds: Record<string, string>;
}) {
  const mptf = usePooledFunds();
  const ocha = useOchaFunds();
  const year = useGlobalYear();
  const wide = useWideLayout();
  const [mptfMetric, setMptfMetric] =
    useState<(typeof POOLED_FUNDS_PAGE_METRICS)[number]>("deposits");
  const [ochaMetric, setOchaMetric] = useState<OchaMetric>("paid");
  const [typology, setTypology] = useState("all");
  const [fundType, setFundType] = useState("all");
  const [mptfFund, setMptfFund] = useDeepLink({
    hashPrefix: "mptf-fund",
    onNavigateAway: (): void => setMptfFund(null),
  });
  const [ochaFund, setOchaFund] = useDeepLink({
    hashPrefix: "ocha-fund",
    onNavigateAway: (): void => setOchaFund(null),
  });
  if (!mptf.value || !ocha.value)
    return (
      <p role="status" className="min-h-96 py-12 text-sm text-gray-500">
        {mptf.error || ocha.error
          ? "Pooled fund data could not be loaded. Please reload to try again."
          : "Loading pooled funds…"}
      </p>
    );
  const mptfData = mptf.value;
  const ochaData = ocha.value;
  const mptfAnnual = mptfData.annual.find((row) => row.year === year);
  const ochaAnnual = ochaData.annual.find((row) => row.year === year);
  if (mptfData.meta.years.includes(year) && !mptfAnnual)
    throw new Error(`MPTF index lists ${year} but has no annual summary`);
  if (ochaData.meta.years.includes(year) && !ochaAnnual)
    throw new Error(`OCHA index lists ${year} but has no annual summary`);
  const years = [
    ...new Set([...mptfData.meta.years, ...ochaData.meta.years]),
  ].sort((a, b) => a - b);

  // Shared funds depend on the year only, never on a switch: both sources
  // report money paid into the fund in that year.
  const sharedMptf = new Set(
    Object.entries(sharedFunds)
      .filter(
        ([mptfId, ochaId]) =>
          (mptfAnnual?.funds[mptfId]?.deposits ?? 0) > 0 &&
          (ochaAnnual?.funds[ochaId]?.paid ?? 0) > 0,
      )
      .map(([mptfId]) => mptfId),
  );
  const sharedOcha = new Set(
    [...sharedMptf].map((mptfId) => sharedFunds[mptfId]),
  );

  // One fixed scale for the page. It comes from the largest total of any
  // measure, portfolio and year, so a switch, filter or year changes only
  // the size of its own chart, never the scale of the other one.
  const scale = fixedPooledFundsScale(mptfData, ochaData);
  const positive = (values: (number | null | undefined)[]) =>
    values.reduce<number>((sum, value) => sum + Math.max(value ?? 0, 0), 0);
  const mptfShown = Object.values(mptfAnnual?.funds ?? {}).filter(
    (f) => typology === "all" || (f.typology ?? "Not specified") === typology,
  );
  const ochaShown = Object.entries(ochaAnnual?.funds ?? {}).filter(
    ([id]) => fundType === "all" || ochaData.funds[id].type === fundType,
  );
  // Row bands are counted before the treemap merges small rows into
  // "Other"; the small error that this can give in short plots is accepted.
  const mptfRows = new Set(
    mptfShown
      .filter((f) => (f[mptfMetric] ?? 0) > 0)
      .map((f) => f.category ?? "Not specified"),
  ).size;
  const ochaRows = new Set(
    ochaShown
      .filter(([, f]) => (f[ochaMetric] ?? 0) > 0)
      .map(([id]) => ochaData.funds[id].type),
  ).size;
  const maxHeight = wide
    ? POOLED_FUNDS_MAX_PLOT_HEIGHT
    : MAX_STACKED_PLOT_HEIGHT;
  const plotHeight = (total: number, rows: number) =>
    fixedScalePlotHeight(total, rows, {
      maxTotal: scale.maxTotal,
      maxRows: scale.maxRows,
      maxHeight,
      band: TREEMAP_ROW_BAND_HEIGHT,
    });
  const mptfHeight = plotHeight(
    positive(mptfShown.map((f) => f[mptfMetric])),
    mptfRows,
  );
  const ochaHeight = plotHeight(
    positive(ochaShown.map(([, f]) => f[ochaMetric])),
    ochaRows,
  );

  const scaleNote =
    "All charts in this section use one fixed scale, so sizes compare across measures, portfolios and years. The measures still mean different things.";

  return (
    <>
      <div className="grid gap-x-10 gap-y-12 lg:grid-cols-2 lg:gap-y-6">
        <Column
          heading="Multi-Partner Trust Fund Office"
          treemapId="mptf-funds-chart"
          treemap={
            mptfAnnual ? (
              <PooledFundsTreemap
                data={mptfData}
                annual={mptfAnnual}
                metric={mptfMetric}
                typology={typology}
                onTypology={setTypology}
                onFund={(id) => navigateToSidebar("mptf-fund", id)}
                plotHeight={mptfHeight}
                sharedIds={sharedMptf}
                measureControl={
                  <SegmentedControl
                    label="MPTF Office measure"
                    value={mptfMetric}
                    onValueChange={(value) =>
                      setMptfMetric(
                        value as (typeof POOLED_FUNDS_PAGE_METRICS)[number],
                      )
                    }
                    options={POOLED_FUNDS_PAGE_METRICS.map((value) => ({
                      value,
                      label: POOLED_FUND_METRICS[value].shortLabel,
                      description: `${POOLED_FUND_METRICS[value].note} ${scaleNote}`,
                    }))}
                  />
                }
              />
            ) : (
              <YearNotice
                year={year}
                years={mptfData.meta.years}
                what="Multi-Partner Trust Fund Office data"
              />
            )
          }
          trends={
            <>
              <ChartHeading as="h3">
                {POOLED_FUND_METRICS[mptfMetric].shortLabel} by fund category
                over time
              </ChartHeading>
              <div className="mt-auto">
                <PooledFundsTrendsChart
                  data={mptfData}
                  metric={mptfMetric}
                  years={years}
                  yAxisMax={scale.trendMax}
                />
              </div>
            </>
          }
        />
        <Column
          heading="Humanitarian pooled funds (OCHA)"
          treemapId="ocha-funds-chart"
          treemap={
            ochaAnnual ? (
              <OchaFundsTreemap
                data={ochaData}
                annual={ochaAnnual}
                metric={ochaMetric}
                fundType={fundType}
                onFundType={setFundType}
                onFund={(id) => navigateToSidebar("ocha-fund", id)}
                plotHeight={ochaHeight}
                sharedIds={sharedOcha}
                measureControl={
                  <SegmentedControl
                    label="OCHA measure"
                    value={ochaMetric}
                    onValueChange={(value) =>
                      setOchaMetric(value as OchaMetric)
                    }
                    options={Object.entries(OCHA_METRICS).map(
                      ([value, item]) => ({
                        value,
                        label: item.label,
                        description: `${item.note} ${scaleNote}`,
                      }),
                    )}
                  />
                }
              />
            ) : (
              <YearNotice
                year={year}
                years={ochaData.meta.years}
                what="OCHA pooled fund data"
              />
            )
          }
          trends={
            <>
              <ChartHeading as="h3">
                {OCHA_METRICS[ochaMetric].label} by fund type over time
              </ChartHeading>
              <div className="mt-auto">
                <OchaFundsTrendsChart
                  data={ochaData}
                  metric={ochaMetric}
                  years={years}
                  yAxisMax={scale.trendMax}
                />
              </div>
            </>
          }
        />
      </div>
      <p className="mt-6 text-sm text-gray-600">
        Do not add the two portfolios together: some funds are in both, so a sum
        would count the same money twice.
        {sharedMptf.size > 0 && (
          <>
            {" "}
            Tiles with a{" "}
            <span
              className="inline-block size-3 border-[3px] align-[-1px]"
              style={{ borderColor: SHARED_FUND_COLOR }}
              aria-hidden="true"
            />{" "}
            dark outline are funds that both sources report.
          </>
        )}
      </p>
      {mptfFund && mptfData.funds[mptfFund] && (
        <div className="contents" data-panel-owner="mptf-funds-chart">
          <PooledFundsSidebar
            key={`mptf:${mptfFund}`}
            data={mptfData}
            fundId={mptfFund}
            onClose={() => {
              setMptfFund(null);
              clearSidebarHash();
            }}
          />
        </div>
      )}
      {ochaFund && ochaData.funds[ochaFund] && (
        <div className="contents" data-panel-owner="ocha-funds-chart">
          <OchaFundsSidebar
            key={`ocha:${ochaFund}`}
            data={ochaData}
            fundId={ochaFund}
            onClose={() => {
              setOchaFund(null);
              clearSidebarHash();
            }}
          />
        </div>
      )}
      {((mptfFund && !mptfData.funds[mptfFund]) ||
        (ochaFund && !ochaData.funds[ochaFund])) && (
        <p role="status" className="mt-4 text-sm text-gray-600">
          This fund is not present in the source data.
        </p>
      )}
    </>
  );
}
