"use client";
import { ChartYearSelector } from "@/components/ChartYearSelector";
import { SectionHeading } from "@/components/ContentHeading";
import { useYearRanges } from "@/lib/useYearRanges";
import { revenueCoverage } from "@/lib/revenueCoverage";

import { useEffect, useMemo, useState } from "react";
import { FinancialFlowColumnSelect } from "./FinancialFlowColumnSelect";
import { SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { cebAggregate, cebFrom } from "@/lib/sources/cebSrc";
import { ChartHeader } from "@un-eosg/ui/components/chart-header";
import { ChartFrame } from "@un-eosg/ui/components/chart-frame";
import { DelayedChartLoading } from "./DelayedChartLoading";
import { SystemFlowDiagram } from "./SystemFlowDiagram";
import { useNearViewport } from "@/hooks/useNearViewport";
import { YearNotice } from "./YearNotice";
import { useGlobalYear } from "@/lib/globalYear";
import { loadStaticData, loadYearData } from "@/lib/data";
import {
  buildSystemFlows,
  type FlowChoices,
  type FlowSpendingData,
  type SystemFlowInput,
} from "@/lib/systemFlows";
import { getSystemGroupingStyle } from "@/lib/systemGroupings";
import { getRegionStyle } from "@/lib/regionGroupings";
import {
  getFinancingInstrumentLabel,
  FINANCING_INSTRUMENT_ORDER,
  getFinancingInstrumentColor,
} from "@/lib/financingInstruments";
import { UN_FUNCTIONS, type FunctionExpenses } from "@/lib/functions";
import { isGovernmentBand, type ContributorData } from "@/lib/contributors";
import { SDG_COLORS, SDG_SHORT_TITLES } from "@/lib/sdgs";
import { formatBudget } from "@/lib/entities";
import type { CountryExpense, Entity } from "@/types";

interface Loaded {
  year: number;
  input: SystemFlowInput;
}
const options = {
  funding: [
    ["contributor", "Contributor"],
    ["category", "Contributor category"],
    ["instrument", "Financing instrument"],
  ],
  organization: [
    ["organization", "Organization"],
    ["category", "Organization category"],
  ],
  spending: [
    ["region", "Region"],
    ["country", "Country / area"],
    ["function", "Function"],
    ["goal", "Goal"],
  ],
} as const;

export function SystemFlows() {
  const yearRanges = useYearRanges();
  const { ref, ready, activate } = useNearViewport<HTMLElement>();
  const [sources, setSources] = useState<{
    spending: FlowSpendingData["meta"];
    functions: FunctionExpenses;
    entities: Entity[];
  } | null>(null);
  const year = useGlobalYear();
  const [shownYear, setShownYear] = useState(year);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [choices, setChoices] = useState<FlowChoices>({
    funding: "instrument",
    organization: "category",
    spending: "function",
    limit: 12,
  });
  const years = sources?.spending.years;
  const hasYearData = years?.includes(year) ?? false;
  if (shownYear !== year) {
    // A new year: clear the state of the previous request.
    setShownYear(year);
    if (sources) setError(false);
  }
  useEffect(() => {
    if (!ready || sources) return;
    let cancelled = false;
    Promise.all([
      loadStaticData<FlowSpendingData["meta"]>(
        "system-flow-spending/index.json",
      ),
      loadStaticData<FunctionExpenses>("function-expenses.json"),
      loadStaticData<Entity[]>("entities.json"),
    ])
      .then(([spending, functions, entities]) => {
        if (!cancelled) {
          setSources({ spending, functions, entities });
          setError(false);
        }
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [ready, retry, sources]);
  useEffect(() => {
    if (!sources || !hasYearData) return;
    let cancelled = false;
    Promise.all([
      yearRanges.entityRevenue.years.includes(year)
        ? loadYearData<SystemFlowInput["revenue"]>("entity-revenue", year)
        : Promise.resolve({}),
      yearRanges.donors.years.includes(year)
        ? loadYearData<Record<string, ContributorData>>("donors", year)
        : Promise.resolve({} as Record<string, ContributorData>),
      loadYearData<CountryExpense[]>("country-expenses", year),
      loadStaticData<SystemFlowInput["spending"]>(
        `system-flow-spending/${year}.json`,
      ),
    ])
      .then(([revenue, contributors, countries, spending]) => {
        if (cancelled) return;
        const functions =
          sources.functions.data.find((row) => row.year === year)?.entities ??
          {};
        const entities = Object.fromEntries(
          sources.entities.map((entity) => {
            const category = entity.system_grouping || "Uncategorized";
            return [
              entity.entity,
              {
                category,
                categoryLabel: getSystemGroupingStyle(category).label,
                label: entity.entity_long || entity.entity,
                color: getSystemGroupingStyle(category).hexColor || "#6b7280",
              },
            ];
          }),
        );
        setLoaded({
          year,
          input: {
            revenue,
            revenueAvailable: yearRanges.entityRevenue.years.includes(year),
            countries: Object.fromEntries(
              countries.map((country) => [
                country.name.toLowerCase(),
                country.iso3,
              ]),
            ),
            contributors: Object.fromEntries(
              Object.entries(contributors).map(([name, contributor]) => [
                name,
                {
                  ...contributor,
                  group:
                    name === "Unattributed"
                      ? "Unattributed"
                      : isGovernmentBand(contributor)
                        ? "Government"
                        : "Non-Government",
                },
              ]),
            ),
            spending,
            functions,
            entities,
          },
        });
        setError(false);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [sources, hasYearData, year, retry, yearRanges]);
  const graph = useMemo(
    () =>
      loaded
        ? buildSystemFlows(loaded.input, choices, (column, key) => {
            if (column === 0)
              return {
                label:
                  choices.funding === "instrument"
                    ? getFinancingInstrumentLabel(key)
                    : key,
                order:
                  choices.funding === "instrument"
                    ? (() => {
                        const index = FINANCING_INSTRUMENT_ORDER.findIndex(
                          (instrument) => instrument === key,
                        );
                        return index < 0
                          ? FINANCING_INSTRUMENT_ORDER.length
                          : index;
                      })()
                    : undefined,
                color:
                  choices.funding === "instrument"
                    ? getFinancingInstrumentColor(key)
                    : key === "Non-Government"
                      ? "var(--color-smoky)"
                      : key === "Unattributed"
                        ? "var(--color-dusty-gray)"
                        : "var(--color-un-blue)",
              };
            const fn = UN_FUNCTIONS.find((item) => item.key === key);
            return {
              label: fn?.label || key,
              fullLabel:
                choices.spending === "goal" && SDG_SHORT_TITLES[Number(key)]
                  ? `SDG ${key}: ${SDG_SHORT_TITLES[Number(key)]}`
                  : undefined,
              color:
                choices.spending === "function"
                  ? fn?.color || "#6b7280"
                  : choices.spending === "goal"
                    ? SDG_COLORS[Number(key)] || "#6b7280"
                    : getRegionStyle(key).color,
            };
          })
        : null,
    [loaded, choices],
  );
  const pending = loaded?.year !== year;
  return (
    <section
      ref={ref}
      tabIndex={-1}
      id="system-flows"
      aria-labelledby="system-flows-title"
      className="mt-12 scroll-mt-40 space-y-3"
    >
      <SectionHeading id="system-flows-title" anchor="system-flows">
        Financial flows
      </SectionHeading>
      {!ready && (
        <button
          type="button"
          onClick={activate}
          data-deferred-chart-trigger=""
          className="min-h-11 rounded-sm border border-gray-300 px-3 text-sm font-medium"
        >
          Load financial flows
        </button>
      )}
      {!ready ? null : years && !hasYearData ? (
        <YearNotice year={year} years={years} what="Financial flow data" />
      ) : (
        <ChartFrame
          header={
            <ChartHeader
              yearControl={<ChartYearSelector />}
              summaries={
                loaded && !error
                  ? [
                      {
                        key: "revenue",
                        label: pending
                          ? `Total revenue · ${loaded.year}`
                          : "Total revenue",
                        value:
                          loaded.input.revenueAvailable === false
                            ? "Unavailable"
                            : (() => {
                                const rows = Object.entries(
                                  loaded.input.revenue,
                                );
                                const total = rows.reduce(
                                  (sum, [, row]) => sum + row.total,
                                  0,
                                );
                                return (
                                  <SrcAggregate
                                    partsId={partsId(
                                      "ceb-entities",
                                      "flows-revenue",
                                      loaded.year,
                                    )}
                                    from={cebFrom(
                                      "entity-revenue",
                                      loaded.year,
                                      "[*].total (sum)",
                                    )}
                                    build={() =>
                                      cebAggregate(
                                        "entity-revenue",
                                        loaded.year,
                                        `Revenue ${loaded.year}, all organizations`,
                                        total,
                                        rows.map(([entity, row]) => [
                                          entity,
                                          row.total,
                                          `[${JSON.stringify(entity)}].total`,
                                        ]),
                                      )
                                    }
                                  >
                                    {formatBudget(total)}
                                  </SrcAggregate>
                                );
                              })(),
                      },
                      {
                        key: "expenditure",
                        label: pending
                          ? `Total expenditure · ${loaded.year}`
                          : "Total expenditure",
                        value:
                          loaded.input.spending.availability?.total === false
                            ? "Unavailable"
                            : (() => {
                                const rows = Object.entries(
                                  loaded.input.spending.entities,
                                );
                                const total = rows.reduce(
                                  (sum, [, row]) => sum + (row.total ?? 0),
                                  0,
                                );
                                return (
                                  <SrcAggregate
                                    partsId={partsId(
                                      "ceb-entities",
                                      "flows-spending",
                                      loaded.year,
                                    )}
                                    from={cebFrom(
                                      "system-flow-spending",
                                      loaded.year,
                                      "entities[*].total (sum)",
                                    )}
                                    build={() =>
                                      cebAggregate(
                                        "system-flow-spending",
                                        loaded.year,
                                        `Expenditure ${loaded.year}, all organizations`,
                                        total,
                                        rows.map(([entity, row]) => [
                                          entity,
                                          row.total ?? 0,
                                          `entities[${JSON.stringify(entity)}].total`,
                                        ]),
                                      )
                                    }
                                  >
                                    {formatBudget(total)}
                                  </SrcAggregate>
                                );
                              })(),
                      },
                    ]
                  : []
              }
            />
          }
        >
          <div className="relative min-h-96" aria-busy={pending}>
            <DelayedChartLoading
              pending={!error && pending}
              requestKey={`${year}-${retry}`}
            />
            {!error && pending && graph && (
              <p
                role="status"
                className="absolute end-0 top-0 z-10 bg-white px-2 text-xs text-gray-600"
              >
                Loading {year}; showing {loaded?.year} until ready…
              </p>
            )}
            {error ? (
              <p role="alert" className="py-12 text-sm text-gray-500">
                The flows could not be loaded.{" "}
                <button
                  className="underline"
                  onClick={() => {
                    setError(false);
                    setRetry((value) => value + 1);
                  }}
                >
                  Try again
                </button>
              </p>
            ) : !graph ? (
              <p role="status" className="py-12 text-sm text-gray-500">
                Loading flows for {year}…
              </p>
            ) : (
              <SystemFlowDiagram
                graph={graph}
                columnControls={(
                  ["funding", "organization", "spending"] as const
                ).map((dimension) => (
                  <FinancialFlowColumnSelect
                    key={dimension}
                    compact
                    showLabel
                    label={
                      dimension === "funding"
                        ? "Revenue by"
                        : dimension === "organization"
                          ? "Through"
                          : "Expenditure by"
                    }
                    value={choices[dimension]}
                    options={options[dimension].map(([value, label]) => ({
                      value,
                      label,
                    }))}
                    onChange={(value) =>
                      setChoices((current) => ({
                        ...current,
                        [dimension]: value,
                      }))
                    }
                  />
                ))}
              />
            )}
          </div>
          {loaded && !pending && (
            <p role="note" className="mt-3 text-sm text-gray-600">
              {revenueCoverage(loaded.year)?.note}
              {loaded.input.spending.availability?.total === false &&
                " Organization expenditure totals are unavailable; geography is a separate reported series."}
              {loaded.input.spending.availability?.goals === false &&
                " Goal breakdown unavailable for this year; no SDG allocation is inferred."}
              {sources &&
                !sources.functions.meta.years.includes(loaded.year) &&
                " Function breakdown unavailable for this year."}
              {loaded.year < 2018 &&
                " Function data uses the legacy classification before 2018."}
            </p>
          )}
        </ChartFrame>
      )}
    </section>
  );
}
