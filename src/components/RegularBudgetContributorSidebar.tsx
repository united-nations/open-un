"use client";
import { InfoHint } from "@/components/InfoHint";
import { SHOW_REGULAR_BUDGET_OUTSTANDING } from "@/lib/featureFlags";
import { formatAssessmentRate } from "@un-eosg/ui/format-budget";

import { ChevronRight } from "lucide-react";
import { FinancialDetailPanel } from "@un-eosg/ui/components/financial-detail-panel";
import {
  FinancialPanelHeading,
  FinancialPanelSection,
} from "@un-eosg/ui/components/financial-panel-parts";
import { LegendLabel } from "@un-eosg/ui/components/legend-label";
import { SidebarControls } from "@/components/SidebarControls";
import { RegularBudgetOutstandingSidebarHistory } from "@/components/RegularBudgetOutstandingSidebarHistory";
import { FinancingInstrumentChart } from "@/components/charts/FinancingInstrumentChart";
import { SourceReferenceLinks } from "@/components/SourceReferenceLinks";
import { Tooltip } from "@un-eosg/ui/components/tooltip";
import { DetailDrawer, DrawerTitle } from "@/components/DetailDrawer";
import { PanelYearSelector } from "@/components/PanelYearSelector";
import { useYearFiles } from "@/hooks/useYearFiles";
import { YearNotice } from "@/components/YearNotice";
import { useGlobalYear } from "@/lib/globalYear";
import { useYearRanges } from "@/lib/useYearRanges";
import type { RegularBudgetContributorsData } from "@/types";
import { regularBudgetCreditNote } from "@/lib/regularBudgetCredits";
import {
  REGULAR_BUDGET_STATUS_STYLES,
  formatAssessmentDate,
  formatAssessmentCurrency,
  regularBudgetAssessmentSources,
} from "@/lib/regularBudgetContributors";

export function RegularBudgetContributorSidebar({
  name,
  years,
  onClose,
}: {
  name: string;
  /** Years of the regular-budget assessment files. */
  years: number[];
  onClose: () => void;
}) {
  const outstandingYears = useYearRanges().regularBudgetOutstanding.years;
  const year = useGlobalYear();
  const loaded = useYearFiles<RegularBudgetContributorsData>(
    "regular-budget-contributors",
    years,
  );
  const loading = !loaded.files && !loaded.error;
  const files: Record<number, RegularBudgetContributorsData> =
    Object.fromEntries(
      (loaded.files ?? []).map(({ key, data }) => [key, data] as const),
    );
  const file = files[year];
  const member = file?.contributors.find((item) => item.name === name);
  const history = [...years]
    .sort((a, b) => a - b)
    .map((value) => ({
      year: value,
      file: files[value],
      member: files[value]?.contributors.find((item) => item.name === name),
    }));
  const memberYears = history
    .filter((item) => item.member)
    .map((item) => item.year);
  const availableYears = [
    ...new Set([
      ...memberYears,
      ...(SHOW_REGULAR_BUDGET_OUTSTANDING ? outstandingYears : []),
    ]),
  ];
  const status = member
    ? REGULAR_BUDGET_STATUS_STYLES[member.payment_status]
    : null;
  return (
    <DetailDrawer
      titleId="regular-budget-contributor-title"
      onClose={onClose}
      className="sm:w-[32rem]"
    >
      <FinancialDetailPanel
        title={<DrawerTitle>{name}</DrawerTitle>}
        titleId="regular-budget-contributor-title"
        subtitle="Regular budget assessed contributions"
        controls={
          <>
            <PanelYearSelector years={loading ? years : availableYears} />
            <SidebarControls
              shareHash={`regular-budget-contributor=${encodeURIComponent(name)}`}
              onClose={onClose}
              closeLabel="Close contributor details"
            />
          </>
        }
        busy={loading}
        notice={
          loaded.error
            ? { tone: "error", description: loaded.error }
            : !loading && !member && memberYears.length === 0
              ? {
                  tone: "empty",
                  description:
                    "No regular-budget assessment is published for this Member State in any year.",
                }
              : undefined
        }
        total={
          member && file
            ? {
                label: "Assessed contributions",
                value: (
                  <Tooltip
                    interactive
                    width={380}
                    content={
                      <SourceReferenceLinks
                        references={regularBudgetAssessmentSources(
                          member,
                          file,
                        )}
                      />
                    }
                  >
                    <InfoHint>
                      {formatAssessmentCurrency(member.assessment_amount)}
                    </InfoHint>
                  </Tooltip>
                ),
              }
            : undefined
        }
        className="bg-white sm:w-full"
      >
        {!member && !loading && !loaded.error && memberYears.length > 0 && (
          <YearNotice
            year={year}
            years={memberYears}
            what={`The regular-budget assessment of ${name}`}
          />
        )}
        {member && file && status && (
          <>
            {file.meta.amount_reconciliation.discrepancies
              .filter((item) => item.name === member.name)
              .map((item) => (
                <p
                  key={item.name}
                  className="mt-3 text-sm text-gray-500"
                  data-assessment-discrepancy
                >
                  This view uses the amount in the assessment circular.
                </p>
              ))}
            {regularBudgetCreditNote(year, file.meta.assessment_total) && (
              <p className="mt-3 text-sm text-gray-500" data-assessment-credit>
                {regularBudgetCreditNote(year, file.meta.assessment_total)}
              </p>
            )}
            <dl className="mt-3 grid grid-cols-[1fr_auto] gap-2 text-sm">
              <dt>Assessment rate</dt>
              <dd className="text-end">
                <Tooltip
                  interactive
                  width={380}
                  content={
                    <SourceReferenceLinks
                      references={regularBudgetAssessmentSources(member, file)}
                    />
                  }
                >
                  <InfoHint>
                    {formatAssessmentRate(member.assessment_rate)}
                  </InfoHint>
                </Tooltip>
              </dd>
              <dt>Payment status</dt>
              <dd className="text-end">
                <LegendLabel label={status.label} color={status.swatch} />
              </dd>
              <dt>Status as of</dt>
              <dd className="text-end">
                {formatAssessmentDate(file.meta.as_of)}
              </dd>
            </dl>
            <FinancialPanelSection heading="Payment timing">
              <dl className="grid grid-cols-[1fr_auto] gap-2 text-sm">
                <dt>End of 30-day due period</dt>
                <dd className="text-end">
                  {formatAssessmentDate(file.meta.due_date)}
                </dd>
                <dt>Listed as paid in full on</dt>
                <dd className="text-end">
                  {member.payment_date
                    ? formatAssessmentDate(member.payment_date)
                    : "Not listed"}
                </dd>
              </dl>
              <p className="mt-2 text-sm text-gray-500">
                The honour roll gives the date of full payment.
                {SHOW_REGULAR_BUDGET_OUTSTANDING &&
                  " The Committee reports outstanding balances on a separate date."}
              </p>
            </FinancialPanelSection>
          </>
        )}
        {SHOW_REGULAR_BUDGET_OUTSTANDING && (
          <RegularBudgetOutstandingSidebarHistory
            name={name}
            year={year}
            assessments={files}
          />
        )}
        <FinancialPanelSection heading="Assessment history">
          {loading ? (
            <p role="status" className="text-sm text-gray-500">
              Loading assessment history…
            </p>
          ) : (
            <>
              <FinancingInstrumentChart
                yearSelect
                compact
                showLegend={false}
                data={history.map((item) => ({
                  year: String(item.year),
                  ...(item.member
                    ? { assessed: item.member.assessment_amount }
                    : {}),
                }))}
                series={[
                  {
                    key: "assessed",
                    label: "Assessed contributions",
                    color: "var(--color-un-blue)",
                  },
                ]}
                tooltipValueFormatter={formatAssessmentCurrency}
                tooltipSources={(value) => {
                  const item = history.find(
                    (row) => row.year === Number(value),
                  );
                  return item?.member && item.file
                    ? regularBudgetAssessmentSources(item.member, item.file)
                    : [];
                }}
              />
              {history.some((item) => !item.member) && (
                <p className="mt-2 text-sm text-gray-500">
                  Some years are unavailable and appear as gaps.
                </p>
              )}
            </>
          )}
          <p className="mt-2 text-sm text-gray-500">
            The circulars show the assessment for each year.
          </p>
        </FinancialPanelSection>
        <FinancialPanelSection heading="Payment status history">
          <div className="space-y-3">
            {[...history].reverse().map((item) => (
              <div
                key={item.year}
                className="grid grid-cols-[3rem_1fr] items-start gap-2 text-sm"
              >
                <span>{item.year}</span>
                {item.member && item.file ? (
                  <div>
                    <a
                      href={
                        item.file.meta.sources.honour_roll.url ||
                        item.file.meta.sources.honour_roll.archive_url
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:underline"
                      aria-label={`${item.year} payment status: Honour Roll (opens in a new tab)`}
                    >
                      <LegendLabel
                        label={
                          REGULAR_BUDGET_STATUS_STYLES[
                            item.member.payment_status
                          ].label
                        }
                        color={
                          REGULAR_BUDGET_STATUS_STYLES[
                            item.member.payment_status
                          ].swatch
                        }
                      />
                    </a>
                    <p className="mt-1 text-xs text-gray-500">
                      {item.member.payment_date
                        ? `Paid in full ${formatAssessmentDate(item.member.payment_date)} · `
                        : ""}
                      Status as of {formatAssessmentDate(item.file.meta.as_of)}
                    </p>
                  </div>
                ) : (
                  <span className="text-gray-500">
                    {loading ? "Loading…" : "Unavailable"}
                  </span>
                )}
              </div>
            ))}
          </div>
        </FinancialPanelSection>
        {file && (
          <details key={year} className="group/sources mt-4">
            <summary className="flex w-fit cursor-pointer list-none items-center gap-1 [&::-webkit-details-marker]:hidden">
              <FinancialPanelHeading subheading>
                Source references
              </FinancialPanelHeading>
              <ChevronRight
                aria-hidden="true"
                className="size-3 group-open/sources:rotate-90"
              />
            </summary>
            <div className="mt-3 flex flex-col gap-2 text-sm">
              {member && (
                <SourceReferenceLinks
                  references={regularBudgetAssessmentSources(member, file)}
                />
              )}
              <a
                className="text-un-blue hover:underline"
                href={
                  file.meta.sources.honour_roll.url ||
                  file.meta.sources.honour_roll.archive_url
                }
                target="_blank"
                rel="noopener noreferrer"
              >
                Payment status: Honour Roll
              </a>
              <a
                className="text-un-blue hover:underline"
                href={file.meta.sources.scale.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Scale of assessments
              </a>
              <p className="text-gray-500">
                Assessments use the source document’s{" "}
                {file.meta.assessment_amount_column.toLowerCase()} column.
                Historical payment statuses reflect each year’s reporting
                snapshot.
              </p>
            </div>
          </details>
        )}
      </FinancialDetailPanel>
    </DetailDrawer>
  );
}
