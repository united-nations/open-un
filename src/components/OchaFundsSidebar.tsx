"use client";

import { useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { FinancialDetailPanel } from "@un-eosg/ui/components/financial-detail-panel";
import { FinancialPanelHeading } from "@un-eosg/ui/components/financial-panel-parts";
import { typography } from "@un-eosg/ui/typography";
import { SegmentedControl } from "@un-eosg/ui/components/segmented-control";
import { DetailDrawer, DrawerTitle } from "@/components/DetailDrawer";
import { SidebarControls } from "@/components/SidebarControls";
import { ExpandableText } from "@/components/ExpandableText";
import { FinancingInstrumentChart } from "@/components/charts/FinancingInstrumentChart";
import { PooledFundsRankedRows } from "@/components/PooledFundsRankedRows";
import { useOchaFundYear } from "@/hooks/useOchaFunds";
import { useGlobalYear } from "@/lib/globalYear";
import { PanelYearSelector } from "@/components/PanelYearSelector";
import { YearNotice } from "@/components/YearNotice";
import { formatPooledAmount } from "@/lib/pooledFunds";
import {
  isUnnamedOchaRecipient,
  OCHA_SOURCE,
  OCHA_METRICS,
} from "@/lib/ochaFunds";
import type { OchaIndex, OchaMetric } from "@/types/ocha";

export function OchaFundsSidebar({
  data,
  fundId,
  onClose,
}: {
  data: OchaIndex;
  fundId: string;
  onClose: () => void;
}) {
  const year = useGlobalYear();
  const hasYearData = data.meta.years.includes(year);
  // "Show all" holds for the year in which the reader chose it.
  const [allProjectsYear, setAllProjectsYear] = useState<number | null>(null);
  const showAllProjects = allProjectsYear === year;
  const [trendMetric, setTrendMetric] = useState<OchaMetric>("allocations");
  const resource = useOchaFundYear(year);
  const identity = data.funds[fundId];
  const fund = resource.value?.funds[fundId];
  const allocationRows = (
    rows: {
      name: string;
      amount: number;
      portalName?: string | null;
      sourceType?: string | null;
    }[],
  ) =>
    rows.map((row) => ({
      id: row.name,
      name: isUnnamedOchaRecipient(row)
        ? `${row.name} (name not given in the source)`
        : row.name,
      amount: row.amount,
      panel: row.portalName
        ? { kind: "entity" as const, value: row.portalName }
        : undefined,
    }));
  return (
    <DetailDrawer
      titleId="ocha-fund-title"
      onClose={onClose}
      swipeToClose
      className="overflow-hidden sm:w-2/3 sm:min-w-[400px] md:w-1/2 lg:w-1/3 lg:min-w-[500px]"
    >
      <FinancialDetailPanel
        titleId="ocha-fund-title"
        className="sm:w-full"
        contentClassName="sidebar-scroll-content"
        title={<DrawerTitle>{identity.name}</DrawerTitle>}
        subtitle={
          identity.type === "CERF"
            ? "OCHA · Global fund"
            : "OCHA · Country-based or regional fund"
        }
        controls={
          <>
            <PanelYearSelector years={data.meta.years} />
            <SidebarControls
              shareHash={`ocha-fund=${encodeURIComponent(fundId)}`}
              onClose={onClose}
              closeLabel="Close OCHA fund details"
            />
          </>
        }
      >
        <div className="space-y-6">
          {year === 2025 && identity.scopeNote && (
            <p className="text-sm text-gray-600">{identity.scopeNote}</p>
          )}
          <div className="space-y-3">
            <p className="text-sm leading-relaxed text-gray-700">
              {identity.type === "CERF"
                ? "CERF is a global humanitarian pooled fund. Its allocations support urgent and underfunded humanitarian responses through UN agencies and other eligible organizations across countries."
                : "An OCHA humanitarian pooled fund or regional funding envelope. Contributions are pooled to support humanitarian projects delivered by UN agencies, international and national NGOs, and other eligible partners."}
            </p>
            <a
              className="inline-flex items-center gap-1.5 text-sm text-un-blue hover:underline"
              href={OCHA_SOURCE}
              target="_blank"
              rel="noopener noreferrer"
            >
              More on the OCHA Data Hub
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
          </div>
          {!hasYearData ? (
            <YearNotice
              year={year}
              years={data.meta.years}
              what="OCHA pooled fund data"
            />
          ) : resource.loading ? (
            <p role="status" className="text-sm">
              Loading OCHA fund data for {year}…
            </p>
          ) : resource.error ? (
            <p role="status" className="text-sm">
              OCHA fund data could not be loaded. Please reload to try again.
            </p>
          ) : !fund ? (
            <p role="status" className="text-sm">
              This fund has no reported observation for {year}. Missing data is
              not zero.
            </p>
          ) : (
            <>
              <section className="space-y-2" data-ocha-annual-figures>
                <FinancialPanelHeading subheading>
                  Annual financial figures
                </FinancialPanelHeading>
                <dl className={`space-y-2 ${typography.body}`}>
                  {(
                    [
                      ["paid", "Contributions received"],
                      ["pledged", "Outstanding pledges"],
                      ["allocations", "Grants approved"],
                    ] as const
                  ).map(([key, label]) => (
                    <div
                      key={key}
                      className="flex items-baseline justify-between gap-4"
                    >
                      <dt className="min-w-0">{label}</dt>
                      <dd className={`shrink-0 ${typography.numeric}`}>
                        {formatPooledAmount(fund[key])}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="text-sm text-gray-600">
                  Contributions use the contribution’s fiscal year; grants use
                  OCHA’s allocation year. Outstanding pledges are not cash
                  received. Approved grants are not expenditure.
                </p>
              </section>
              <PooledFundsRankedRows
                title="Contributions received by contributor"
                rows={fund.contributors.map((row) => ({
                  id: `${row.name}:${row.sourceType}`,
                  name: row.name,
                  amount: row.paid,
                  panel: row.portalName
                    ? {
                        kind: "donor" as const,
                        value: row.portalName,
                      }
                    : undefined,
                }))}
              />
              <PooledFundsRankedRows
                title="Outstanding pledges by contributor"
                rows={fund.contributors.map((row) => ({
                  id: `${row.name}:${row.sourceType}`,
                  name: row.name,
                  amount: row.pledged,
                }))}
                color="#6b7280"
              />
              <PooledFundsRankedRows
                title="Grants approved by recipient"
                rows={allocationRows(fund.organizations)}
                color="#bb663c"
              />
              {fund.organizations.some(isUnnamedOchaRecipient) && (
                <p className="text-sm text-gray-600">
                  For some grants the Data Hub gives only the recipient’s
                  organization type (UN agency, international NGO or national
                  NGO), not its name. These grants are not assigned to any
                  organization, and UN organization panels do not include them.
                </p>
              )}
              <PooledFundsRankedRows
                title="Grants approved by sector"
                rows={allocationRows(fund.sectors)}
                color="#bb663c"
              />
              <PooledFundsRankedRows
                title="Grants approved by destination"
                rows={allocationRows(fund.countries)}
                color="#bb663c"
              />
              {fund.projects.length > 0 && (
                <section className="space-y-3">
                  <FinancialPanelHeading subheading>
                    Projects ({fund.projects.length})
                  </FinancialPanelHeading>
                  {(showAllProjects
                    ? fund.projects
                    : fund.projects.slice(0, 10)
                  ).map((project) => (
                    <div
                      key={project.code}
                      className="border-b border-gray-100 pb-3 text-sm"
                    >
                      <div className="flex items-baseline justify-between gap-4">
                        <span className="text-gray-500">{project.code}</span>
                        <span className="shrink-0 tabular-nums">
                          {formatPooledAmount(project.amount)}
                        </span>
                      </div>
                      {project.title && (
                        <ExpandableText className="mt-1 text-sm leading-relaxed text-gray-700">
                          <p>{project.title}</p>
                        </ExpandableText>
                      )}
                      <p className="mt-1 text-xs text-gray-500">
                        {project.organization}
                        {identity.type === "CERF"
                          ? ` · ${project.country}`
                          : ""}
                      </p>
                    </div>
                  ))}
                  {fund.projects.length > 10 && (
                    <button
                      type="button"
                      className="mt-2 text-xs text-gray-600 underline hover:text-gray-900"
                      onClick={() =>
                        setAllProjectsYear(showAllProjects ? null : year)
                      }
                    >
                      {showAllProjects
                        ? "Show fewer projects"
                        : `Show all ${fund.projects.length} projects`}
                    </button>
                  )}
                </section>
              )}
              <p className="text-sm text-gray-600">
                Contributions do not identify which donor financed a recipient
                or project. Some funds also appear in the Multi-Partner Trust
                Fund Office portfolio. Do not add these figures to MPTF Office,
                CEB or Secretariat totals.
              </p>
            </>
          )}
          <section className="space-y-2">
            <FinancialPanelHeading subheading>
              {OCHA_METRICS[trendMetric].label} over time
            </FinancialPanelHeading>
            <SegmentedControl
              label="OCHA fund trend measure"
              value={trendMetric}
              onValueChange={(value) => setTrendMetric(value as OchaMetric)}
              options={Object.entries(OCHA_METRICS).map(([value, item]) => ({
                value,
                label: item.label,
                description: item.note,
              }))}
            />
            <FinancingInstrumentChart
              yearSelect
              data={data.annual.map((annual) => ({
                year: String(annual.year),
                amount: annual.funds[fundId]?.[trendMetric] ?? null,
              }))}
              series={[
                {
                  key: "amount",
                  label: OCHA_METRICS[trendMetric].label,
                  color: OCHA_METRICS[trendMetric].color,
                },
              ]}
              showLegend={false}
              allowNegative
              height={240}
              accessibleTableLabel={`${identity.name}: contributions and allocations`}
            />
          </section>
          <details className="text-sm text-gray-600">
            <summary className="cursor-pointer">Source references</summary>
            <div className="mt-3 space-y-2">
              <p>
                Source:{" "}
                <a className="underline" href={OCHA_SOURCE}>
                  OCHA Pooled Funds Data Hub
                </a>
                , official contribution, sector allocation and project
                downloads. Retrieved{" "}
                {resource.value?.snapshotAt.slice(0, 10) ??
                  data.meta.snapshotAt.slice(0, 10)}
                .
              </p>
              <p>
                Project amounts follow the published sector allocations.
                Separately reported project budgets can differ; missing project
                details do not reduce the financial totals. Regional
                contributions are retained in their reported envelopes, without
                assigning them to countries.
              </p>
              <Link
                className="underline"
                href="/about/#ocha-pooled-funds-methodology"
              >
                OCHA pooled funds methodology
              </Link>
            </div>
          </details>
        </div>
      </FinancialDetailPanel>
    </DetailDrawer>
  );
}
