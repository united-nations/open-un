"use client";

import { ExpandHint } from "@/components/ExpandHint";
import { FinancialBreakdownRow } from "@un-eosg/ui/components/financial-breakdown-row";

import { useEffect, useId, useState } from "react";
import { PanelYearSelector } from "@/components/PanelYearSelector";
import { YearNotice } from "@/components/YearNotice";
import { GroupedTreemap } from "@un-eosg/ui/components/grouped-treemap";
import { FinancialDetailPanel } from "@un-eosg/ui/components/financial-detail-panel";
import {
  FinancialPanelSection,
  FinancialPanelBar,
} from "@un-eosg/ui/components/financial-panel-parts";
import { SourceReferenceLinks } from "@/components/SourceReferenceLinks";
import { SourceReferenceList } from "@/components/SourceReferenceList";
import { SidebarControls } from "@/components/SidebarControls";
import { DetailDrawer, DrawerTitle } from "@/components/DetailDrawer";
import { loadStaticData } from "@/lib/data";
import { formatBudget } from "@un-eosg/ui/format-budget";
import type {
  XBContributorsData,
  XBContributorRow,
  XBContributorSeries,
  BudgetNodeSource,
} from "@/types";
import { BIG_CHART_HEIGHT_CLASS } from "@/components/charts/treemapSizing";
import { useListOptions } from "@/hooks/useListOptions";
import { useChartSearch } from "@/hooks/useChartSearch";
import { searchListItems } from "@/lib/listFilter";
import { memberStateKeywords } from "@/lib/memberStateTerms";
import type { RankedDetailItem } from "@un-eosg/ui/components/ranked-detail-list";

const UNODC_MEASURE_NOTE =
  "Pledged contributions, rather than money received or expenditure.";

export function ContributorSourceReferences({
  series,
  row,
  collapsible = true,
}: {
  series: XBContributorSeries;
  row?: XBContributorRow;
  collapsible?: boolean;
}) {
  const seen = new Set<string>();
  const references: BudgetNodeSource[] =
    series.entity === "UNODC"
      ? (row?.sources ?? series.sources)
          .filter((source) => {
            const key = `${source.url}:${source.pdfPage ?? ""}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          })
          .map((source) => ({
            ...source,
            rowLabel: row?.name ?? "UNODC overall pledged contributions",
            columnHeader: String(series.year),
            tableTitle: source.pdfPage ? source.tableTitle : undefined,
          }))
      : (row?.sources ?? series.sources);
  const content = (
    <div className="mt-3 space-y-2 text-sm text-gray-600">
      {!row && series.reportedTotal !== null && (
        <p>Reported source total: {formatBudget(series.reportedTotal)}.</p>
      )}
      {!row && !!series.difference && !series.differenceIsRounding && (
        <p>Unallocated source difference: {formatBudget(series.difference)}.</p>
      )}
      {series.notes.map((note) => (
        <p key={note}>{note}</p>
      ))}
      {!row &&
        series.otherCategories
          .filter((category) => category.amount !== 0)
          .map((category) => (
            <div key={category.name}>
              <p>
                {category.name}: {formatBudget(category.amount)}
                {series.entity === "ITC" && category.name === "Revolving funds"
                  ? " (a funding category, not a named contributor)."
                  : "."}
              </p>
              <SourceReferenceLinks references={category.sources} />
            </div>
          ))}
      <SourceReferenceList references={references} />
    </div>
  );
  return collapsible ? (
    <details className="mt-3">
      <summary className="cursor-pointer text-sm font-medium">
        Source references
      </summary>
      {content}
    </details>
  ) : (
    content
  );
}

function measureNote(series: XBContributorSeries): string {
  if (series.entity === "UNODC") return UNODC_MEASURE_NOTE;
  if (series.entity === "UN-HABITAT")
    return "Provisional contributions and transfers covering only part of UN-Habitat’s funding.";
  return "Reported funding received; not directly comparable with the other sources.";
}

/** A listed contributor; its info button shows its sources here. */
function XBContributorRowItem({
  row,
  maximum,
  withDetails,
}: {
  row: XBContributorRow;
  maximum: number;
  withDetails: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  return (
    <FinancialBreakdownRow
      label={row.name}
      value={formatBudget(row.amount)}
      tooltip={row.name}
      href={null}
      reserveToggle={false}
      bar={
        <FinancialPanelBar
          percent={maximum > 0 ? Math.max(0, (row.amount / maximum) * 100) : 0}
          color="var(--color-un-blue)"
        />
      }
      {...(withDetails && {
        expanded,
        onToggle: () => setExpanded(!expanded),
        toggleKind: "details" as const,
        controls: detailsId,
      })}
    >
      <div id={detailsId} className="mt-1 mb-2 border-s border-gray-200 ps-3">
        <ContributorDetails row={row} />
      </div>
    </FinancialBreakdownRow>
  );
}

function ContributorDetails({ row }: { row: XBContributorRow }) {
  return (
    <div className="space-y-3 text-sm">
      {row.grouped && (
        <p>
          This is a grouped counterparty as reported by the source; its members
          are not individually identified.
        </p>
      )}
      {row.needsReview && (
        <p>The schedule lists this contributor under the name shown.</p>
      )}
      {row.sources.some((source) => !source.pdfPage) && (
        <details>
          <summary className="cursor-pointer text-sm font-medium">
            Source references
          </summary>
          <div className="mt-3">
            <SourceReferenceList
              references={row.sources.filter((source) => !source.pdfPage)}
            />
          </div>
        </details>
      )}
      {row.components.map((component) => (
        <div key={component.id}>
          <p className="flex justify-between gap-4">
            <span>{component.label}</span>
            <span>{formatBudget(component.amount)}</span>
          </p>
          <SourceReferenceLinks references={component.sources} />
        </div>
      ))}
    </div>
  );
}

function ContributorDialog({
  name,
  entity,
  scope,
  year,
  data,
  onClose,
}: {
  name: string;
  entity: string;
  scope: string;
  /** The global year; the dialog has no year of its own. */
  year: number;
  data: XBContributorsData;
  onClose: () => void;
}) {
  const seriesOfScope = data.series.filter(
    (item) => item.entity === entity && item.scope === scope,
  );
  const series = seriesOfScope.find((item) => item.year === year);
  const row = series?.rows.find((item) => item.name === name);
  const itemYears = seriesOfScope
    .filter((item) => item.rows.some((candidate) => candidate.name === name))
    .map((item) => item.year);
  return (
    <DetailDrawer
      titleId="xb-contributor-title"
      onClose={onClose}
      className="sm:w-[32rem]"
    >
      <FinancialDetailPanel
        className="sm:w-full"
        title={<DrawerTitle>{name}</DrawerTitle>}
        titleId="xb-contributor-title"
        subtitle={`${entity} · ${year}`}
        notice={
          !row && itemYears.length === 0
            ? {
                tone: "empty",
                description:
                  "No contributor data is published for this contributor in any year.",
              }
            : undefined
        }
        controls={
          <>
            <PanelYearSelector years={itemYears} />
            <SidebarControls
              onClose={onClose}
              closeLabel="Close contributor details"
            />
          </>
        }
        total={
          series && row
            ? { label: series.measure, value: formatBudget(row.amount) }
            : undefined
        }
      >
        {!row && itemYears.length > 0 && (
          <YearNotice
            year={year}
            years={itemYears}
            what={`Contributor data for ${name}`}
          />
        )}
        {series && row && (
          <>
            <p className="mb-3 text-sm">{measureNote(series)}</p>
            {series.entity === "UNODC" ? (
              row.grouped && (
                <p className="mb-3 text-sm">
                  This is a grouped counterparty as reported by the source.
                </p>
              )
            ) : (
              <FinancialPanelSection heading="Reported destinations">
                <ContributorDetails row={row} />
              </FinancialPanelSection>
            )}
            <ContributorSourceReferences series={series} row={row} />
          </>
        )}
      </FinancialDetailPanel>
    </DetailDrawer>
  );
}

/** Source-specific donor measures, with partial coverage visible before amounts. */
export function XBContributorPanel({
  entity,
  year,
  scope = "entity",
  compact = false,
  onSourceSeriesChange,
}: {
  entity: string;
  /** The global year (the panel and its dialog have no year of their own). */
  year: number;
  scope?: string;
  compact?: boolean;
  onSourceSeriesChange?: (series: XBContributorSeries | null) => void;
}) {
  const chartSearch = useChartSearch("contributors");
  const listOptions = useListOptions(null, { filter: false });
  const [data, setData] = useState<XBContributorsData | null>(null);
  const [error, setError] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    loadStaticData<XBContributorsData>("secretariat-xb-contributors.json")
      .then((value) => {
        if (active) setData(value);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, []);
  const isUNODC = entity === "UNODC";
  const records =
    data?.series.filter(
      (series) =>
        series.entity === entity && (!isUNODC || series.scope === "entity"),
    ) ?? [];
  const selectedYear = year;
  const effectiveScope = isUNODC || !compact ? "entity" : scope;
  const years = [
    ...new Set(
      records
        .filter((item) => item.scope === effectiveScope)
        .map((item) => item.year),
    ),
  ].sort((a, b) => a - b);
  const series = records.find(
    (item) => item.year === selectedYear && item.scope === effectiveScope,
  );
  useEffect(() => {
    onSourceSeriesChange?.(series ?? null);
  }, [onSourceSeriesChange, series]);
  const rows = series?.rows.filter((row) => row.amount !== 0) ?? [];
  const maximum = Math.max(0, ...rows.map((row) => row.amount));
  // The chart draws positive amounts only. A contributor with a negative
  // amount is a row of the List view and opens the same dialog.
  const negativeListItems: RankedDetailItem[] = rows
    .filter((row) => row.amount < 0)
    .map((row) => ({
      id: `negative:${row.name}`,
      selected: row.name === selected,
      label: row.name,
      amount: row.amount,
      value: formatBudget(row.amount),
      color: "var(--color-un-blue)",
      group: series
        ? { key: "contributors", label: series.scopeLabel }
        : undefined,
      onOpen: () => setSelected(row.name),
    }));
  if (!data)
    return (
      <p role="status" className="text-sm text-gray-500">
        {error
          ? "Contributor data could not be loaded."
          : "Loading contributor data…"}
      </p>
    );
  return (
    <div className="space-y-3" data-xb-contributor-panel={entity}>
      {!series ? (
        compact ? (
          <p className="text-sm text-gray-600">
            No contributor breakdown is available for this{" "}
            {scope === "entity" ? "entity" : "account or fund group"} in{" "}
            {selectedYear}.
          </p>
        ) : years.length > 0 ? (
          <YearNotice
            year={selectedYear}
            years={years}
            what={`The contributor breakdown of ${entity}`}
          />
        ) : (
          <p className="text-sm text-gray-600">
            No contributor breakdown is available for {entity} in any year.
          </p>
        )
      ) : (
        <>
          <p className="text-sm text-gray-600">{measureNote(series)}</p>
          {compact ? (
            <>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt>
                    {isUNODC
                      ? "Total pledged contributions"
                      : "Listed contributor amounts"}
                  </dt>
                  <dd>{formatBudget(series.contributorTotal)}</dd>
                </div>
              </dl>
              {!isUNODC && <ExpandHint info="its sources" />}
              <ul className="space-y-0.5">
                {(showAll ? rows : rows.slice(0, 10)).map((row) => (
                  <XBContributorRowItem
                    key={row.name}
                    row={row}
                    maximum={maximum}
                    withDetails={!isUNODC}
                  />
                ))}
              </ul>
              {rows.length > 10 && (
                <button
                  type="button"
                  className="text-sm text-un-blue underline"
                  onClick={() => setShowAll((value) => !value)}
                >
                  {showAll
                    ? "Show fewer contributors"
                    : `Show all ${rows.length} reported contributors`}
                </button>
              )}
            </>
          ) : (
            <GroupedTreemap<never, never, XBContributorRow, never>
              search={chartSearch}
              narrowView="chart"
              listOptions={listOptions}
              additionalListItems={searchListItems(
                negativeListItems,
                chartSearch.value,
              )}
              selectedId={selected}
              viewControlPlacement="start"
              totalLabel="Listed amounts"
              showRowLabels={false}
              showLeafValues
              plotClassName={BIG_CHART_HEIGHT_CLASS}
              formatValue={formatBudget}
              rows={[
                {
                  key: "contributors",
                  label: series.scopeLabel,
                  leaves: rows
                    .filter((row) => row.amount > 0)
                    .map((row) => ({
                      key: row.name,
                      label: row.name,
                      keywords: memberStateKeywords(row.name),
                      value: row.amount,
                      color: "var(--color-un-blue)",
                      data: row,
                      onActivate: () => setSelected(row.name),
                    })),
                },
              ]}
              summaries={[
                {
                  key: "listed",
                  label: isUNODC
                    ? "Total pledged contributions"
                    : "Listed contributor amounts",
                  value: formatBudget(
                    rows.reduce((total, row) => total + row.amount, 0),
                  ),
                },
              ]}
              emptyContent={
                <p className="p-4 text-sm text-gray-500">
                  No positive contributor amounts are reported.
                </p>
              }
            />
          )}
          {compact && !onSourceSeriesChange && (
            <ContributorSourceReferences series={series} />
          )}
        </>
      )}
      {!compact && selected && (
        <ContributorDialog
          name={selected}
          entity={entity}
          scope={effectiveScope}
          year={selectedYear}
          data={data}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
