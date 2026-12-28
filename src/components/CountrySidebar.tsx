"use client";

import { PanelOwnPageLink } from "@/components/PanelOwnPageLink";
import { usePanelLink, rowLink } from "@/hooks/usePanelLink";
import { PanelLinkArrow } from "@/components/PanelLinkArrow";
import { Src, SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { cebFrom, countryAggregate } from "@/lib/sources/cebSrc";
import { useYearResource } from "@/hooks/useYearResource";
import { formatBudget as sharedFormatBudget } from "@un-eosg/ui/format-budget";
import { DelayedChartLoading } from "@/components/DelayedChartLoading";

import { ExternalLink } from "lucide-react";
import { SidebarControls } from "@/components/SidebarControls";
import { type ElementType, useCallback, useEffect, useState } from "react";
import { formatBudget } from "@/lib/entities";
import { DetailDrawer, DrawerTitle } from "@/components/DetailDrawer";
import memberStates from "@/lib/search/member-states.json";
import { FinancialDetailPanel } from "@un-eosg/ui/components/financial-detail-panel";
import {
  FinancialPanelHeading,
  FinancialPanelTotalRow,
  FinancialPanelRankedRow,
  FinancialPanelBar,
  FinancialPanelGoalBadge,
} from "@un-eosg/ui/components/financial-panel-parts";
import { useYearRanges } from "@/lib/useYearRanges";
import { useGlobalYear } from "@/lib/globalYear";
import { PanelYearSelector } from "@/components/PanelYearSelector";
import { YearNotice } from "@/components/YearNotice";
import { loadUninfoCountry, loadYearData, UninfoCountryFull } from "@/lib/data";
import { UninfoFundingBar } from "@/components/UninfoFundingBar";
import { compareUninfo, isUninfoSortKey } from "@/lib/uninfoSort";
import { UninfoProjectTable } from "@/components/UninfoProjectTable";
import { ResultsFramework } from "@/components/ResultsFramework";
import { SDG_COLORS, SDG_SHORT_TITLES } from "@/lib/sdgs";
import { Tooltip } from "@un-eosg/ui/components/tooltip";
import { ActivitiesLink } from "@/components/ActivitiesLink";
import {
  SHOW_ACTIVITIES,
  SHOW_UNINFO,
  SHOW_UNINFO_SORT_CONTROLS,
} from "@/lib/featureFlags";
import { SortSelector, SortOption } from "@/components/ui/sort-selector";

const UNINFO_SORT_OPTIONS: SortOption[] = [
  { value: "sdg_number", label: "SDG Number" },
  { value: "available", label: "Available resources" },
  { value: "required", label: "Required resources" },
  { value: "spent", label: "Expenditure" },
  { value: "funding_gap", label: "Funding gap" },
  { value: "spending_gap", label: "Available resources less expenditure" },
];

// Cumulative display levels; retain all existing content for now.
type CooperationFrameworkLevel =
  | "links"
  | "financials"
  | "results"
  | "projects";
const COOPERATION_FRAMEWORK_LEVEL: CooperationFrameworkLevel = "projects";
const COOPERATION_FRAMEWORK_VISIBILITY: Record<
  CooperationFrameworkLevel,
  { financials: boolean; results: boolean; projects: boolean }
> = {
  links: { financials: false, results: false, projects: false },
  financials: { financials: true, results: false, projects: false },
  results: { financials: true, results: true, projects: false },
  projects: { financials: true, results: true, projects: true },
};
const cooperationFrameworkVisibility =
  COOPERATION_FRAMEWORK_VISIBILITY[COOPERATION_FRAMEWORK_LEVEL];

interface CountryData {
  iso3: string;
  name: string;
  total: number;
  entities: Record<string, number>;
  /** Year-scoped source scope of an organization key (display only). */
  entityLabels?: Record<string, string>;
}

interface CountrySidebarProps {
  /** Names the country; the panel loads the data of the page year. */
  country: Pick<CountryData, "iso3" | "name">;
  onClose: () => void;
}

const formatBudgetFixed = sharedFormatBudget;

export function CountrySidebar({ country, onClose }: CountrySidebarProps) {
  const panelLink = usePanelLink();
  const [showAllEntities, setShowAllEntities] = useState(false);

  // Year selection
  const yearRanges = useYearRanges();
  const availableYears = [...yearRanges.countryExpenses.years].sort(
    (a, b) => b - a,
  );
  const selectedYear = useGlobalYear();
  const hasYearData = availableYears.includes(selectedYear);
  const loadYear = useCallback(async (): Promise<CountryData | null> => {
    const data = await loadYearData<CountryData[]>(
      "country-expenses",
      selectedYear,
    );
    return data.find((item) => item.iso3 === country.iso3) ?? null;
  }, [selectedYear, country.iso3]);
  const {
    value: yearCountry,
    loading: loadingYear,
    error: yearError,
  } = useYearResource<CountryData | null>(
    `${country.iso3}-${selectedYear}`,
    null,
    !hasYearData,
    loadYear,
    null,
  );

  // UNINFO Cooperation Framework data
  const [uninfoResult, setUninfoResult] = useState<{
    iso3: string;
    data: UninfoCountryFull | null;
  } | null>(null);
  const uninfoData =
    uninfoResult?.iso3 === country.iso3 ? uninfoResult.data : null;
  const [uninfoSort, setUninfoSort] = useState("sdg_number");

  // Load UNINFO data (single file with SDGs + projects)
  useEffect(() => {
    if (!SHOW_UNINFO) return;
    let cancelled = false;
    loadUninfoCountry(country.iso3)
      .then((data) => {
        if (!cancelled) setUninfoResult({ iso3: country.iso3, data });
      })
      .catch(() => {
        if (!cancelled) setUninfoResult({ iso3: country.iso3, data: null });
      });
    return () => {
      cancelled = true;
    };
  }, [country.iso3]);

  // Sort entities by amount descending (use year-specific data)
  const sortedEntities = Object.entries(yearCountry?.entities ?? {}).sort(
    (a, b) => b[1] - a[1],
  );
  const displayedEntities = showAllEntities
    ? sortedEntities
    : sortedEntities.slice(0, 10);
  const maxEntityTotal = sortedEntities.length > 0 ? sortedEntities[0][1] : 0;

  const sidebarTitleId = `country-sidebar-title`;

  // The contributor of the same name, for Member States only: the official
  // name is the contributor's name in the CEB data.
  const memberState = memberStates.memberStates.find(
    (state) => state.iso3 === country.iso3,
  );

  return (
    <DetailDrawer
      titleId={sidebarTitleId}
      onClose={onClose}
      swipeToClose
      className="overflow-hidden sm:w-2/3 sm:min-w-[400px] md:w-1/2 lg:w-1/3 lg:min-w-[500px]"
    >
      <FinancialDetailPanel
        title={<DrawerTitle>{country.name}</DrawerTitle>}
        titleId={sidebarTitleId}
        className="sm:w-full"
        controls={
          <>
            <PanelYearSelector years={availableYears} />
            <SidebarControls
              shareHash={`country=${encodeURIComponent(country.iso3)}`}
              onClose={onClose}
              closeLabel="Close sidebar"
            />
          </>
        }
      >
        <PanelOwnPageLink
          drawer="country"
          value={country.iso3}
          name={country.name}
        />
        <div className="relative space-y-6">
          <DelayedChartLoading
            pending={loadingYear}
            requestKey={selectedYear}
          />
          {yearError && (
            <p role="status" className="text-sm text-gray-500">
              Data could not be loaded for {selectedYear}.
            </p>
          )}
          {!hasYearData && (
            <YearNotice
              year={selectedYear}
              years={availableYears}
              what="Country expenditure data"
            />
          )}
          {/* Summary stats */}
          {hasYearData && (
            <div>
              <FinancialPanelHeading className="mb-3">
                UN System expenditure in {country.name}
              </FinancialPanelHeading>
              <p className="mb-3 text-sm text-gray-600">
                Expenditure of UN System organizations in this location, not
                what {country.name} contributes.
                {memberState && (
                  <>
                    {" "}
                    <a
                      {...rowLink(
                        panelLink({ drawer: "donor", value: memberState.name }),
                      )}
                      className="text-un-blue underline underline-offset-2 hover:text-un-blue-dark"
                    >
                      Contributions from {memberState.name}
                    </a>
                  </>
                )}
              </p>
              <div className="space-y-3">
                <FinancialPanelTotalRow
                  label={`Expenditure in ${country.name}`}
                  value={
                    loadingYear ? (
                      "Loading…"
                    ) : yearError || yearCountry === null ? (
                      "Unavailable"
                    ) : (
                      <SrcAggregate
                        partsId={partsId(
                          "ceb-countries",
                          yearCountry.iso3,
                          selectedYear,
                        )}
                        from={cebFrom(
                          "country-expenses",
                          selectedYear,
                          `[iso3=${yearCountry.iso3}].total`,
                        )}
                        build={() =>
                          countryAggregate(selectedYear, yearCountry)
                        }
                      >
                        {formatBudget(yearCountry.total)}
                      </SrcAggregate>
                    )
                  }
                />
                <FinancialPanelTotalRow
                  label="Organizations active"
                  value={
                    loadingYear || yearError || yearCountry === null
                      ? "—"
                      : sortedEntities.length
                  }
                />
              </div>
              {!loadingYear && !yearError && yearCountry === null && (
                <p className="mt-2 text-sm text-gray-500" role="status">
                  Expenditure data unavailable for this country and year.
                </p>
              )}
              <FinancialPanelHeading subheading className="mt-4">
                Expenditure by organization
              </FinancialPanelHeading>
              <div className="mt-2 space-y-2">
                {displayedEntities.map(([entity, amount]) => {
                  const normalizedWidth = (amount / maxEntityTotal) * 100;
                  return (
                    <FinancialPanelRankedRow
                      key={entity}
                      label={yearCountry?.entityLabels?.[entity] ?? entity}
                      value={
                        yearCountry ? (
                          <Src
                            kind="data"
                            from={cebFrom(
                              "country-expenses",
                              selectedYear,
                              `[iso3=${yearCountry.iso3}].entities[${JSON.stringify(entity)}]`,
                            )}
                          >
                            {formatBudgetFixed(amount)}
                          </Src>
                        ) : (
                          formatBudgetFixed(amount)
                        )
                      }
                      {...panelLink({ drawer: "organization", value: entity })}
                    >
                      <FinancialPanelBar
                        percent={normalizedWidth}
                        color="var(--color-un-blue)"
                      />
                    </FinancialPanelRankedRow>
                  );
                })}

                {!showAllEntities && sortedEntities.length > 10 && (
                  <button
                    onClick={() => setShowAllEntities(true)}
                    className="mt-2 text-xs text-gray-600 underline hover:text-gray-900"
                  >
                    Show all {sortedEntities.length} entities
                  </button>
                )}
              </div>
            </div>
          )}

          {SHOW_ACTIVITIES && (
            <ActivitiesLink
              filter={{ country: country.iso3 }}
              name={country.name}
              year={selectedYear}
            />
          )}

          {/* UN Cooperation Framework Section */}
          {SHOW_UNINFO && (
            <div className="border-t border-gray-200 pt-6">
              <FinancialPanelHeading className="mb-1">
                UNSDG Cooperation Framework financials
              </FinancialPanelHeading>

              {!uninfoData ? (
                <p className="text-xs text-gray-500 italic">
                  UNINFO has no 2024 Cooperation Framework financial data for
                  this country.
                </p>
              ) : (
                <>
                  <p className="text-xs text-gray-500">
                    {uninfoData.geographic_scope === "workspace"
                      ? `Shared workspace totals for ${uninfoData.workspace_countries.join(", ")}; these are not allocations to this country.`
                      : "Country programme data only, not representative of total expenditure."}
                    {` Financial totals were queried for ${uninfoData.year}.`}
                  </p>
                  <div className="mt-2 mb-4 flex flex-wrap gap-x-4 gap-y-2">
                    <a
                      href={`https://uninfo.org/v2/location/${uninfoData.workspace_id}/programming/analysis/sdgs`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-un-blue hover:underline"
                    >
                      View on UNINFO <ExternalLink className="h-3 w-3" />
                    </a>
                    <a
                      href={`https://unsdg.un.org/un-in-action/${country.name.toLowerCase().replace(/\s+/g, "-")}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-un-blue hover:underline"
                    >
                      UNSDG country page <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>

                  {selectedYear !== 2024 &&
                    cooperationFrameworkVisibility.financials && (
                      <p className="text-xs text-gray-500 italic">
                        Data only available for 2024.
                      </p>
                    )}
                  {selectedYear === 2024 &&
                    cooperationFrameworkVisibility.financials && (
                      <>
                        {/* Overall */}
                        <div>
                          <FinancialPanelHeading subheading>
                            Overall
                          </FinancialPanelHeading>
                          <div className="mt-2">
                            <UninfoFundingBar
                              required={uninfoData.totals.required}
                              available={uninfoData.totals.available}
                              spent={uninfoData.totals.spent}
                              notReported={uninfoData.totals.notReported}
                              notReportedRows={
                                uninfoData.totals.notReportedRows
                              }
                              rows={uninfoData.totals.rows}
                            />
                          </div>
                        </div>

                        {/* By SDG */}
                        <div className="mt-4">
                          <div className="flex items-center justify-between">
                            <FinancialPanelHeading subheading>
                              By SDG
                            </FinancialPanelHeading>
                            {SHOW_UNINFO_SORT_CONTROLS && (
                              <SortSelector
                                options={UNINFO_SORT_OPTIONS}
                                selected={uninfoSort}
                                onChange={setUninfoSort}
                              />
                            )}
                          </div>
                          <div className="mt-2 space-y-1.5">
                            {(() => {
                              const entries = Object.entries(uninfoData.sdgs);
                              const sorted = entries.sort((a, b) => {
                                const [, ma] = a,
                                  [, mb] = b;
                                const goalOrder = (key: string) =>
                                  key === "unclassified" ? 18 : Number(key);
                                if (uninfoSort === "sdg_number")
                                  return goalOrder(a[0]) - goalOrder(b[0]);
                                if (isUninfoSortKey(uninfoSort))
                                  return (
                                    compareUninfo(ma, mb, uninfoSort) ||
                                    goalOrder(a[0]) - goalOrder(b[0])
                                  );
                                return goalOrder(a[0]) - goalOrder(b[0]);
                              });
                              const maxVal = Math.max(
                                1,
                                ...entries.map(([, m]) =>
                                  Math.max(m.required, m.available, m.spent),
                                ),
                              );
                              return sorted.map(([sdgNum, metrics]) => {
                                const unclassified = sdgNum === "unclassified";
                                const sdg = Number(sdgNum);
                                const label = unclassified
                                  ? "Not classified by SDG"
                                  : SDG_SHORT_TITLES[sdg];
                                const color = unclassified
                                  ? "#6b7280"
                                  : SDG_COLORS[sdg];
                                // A link, or a tooltip target without a panel.
                                const Row = (
                                  unclassified ? "div" : "a"
                                ) as ElementType;
                                const barWidth =
                                  (Math.max(
                                    0,
                                    metrics.required,
                                    metrics.available,
                                    metrics.spent,
                                  ) /
                                    maxVal) *
                                  100;
                                return (
                                  <Tooltip
                                    key={sdgNum}
                                    interactive
                                    touch={
                                      unclassified ? "toggles" : "activates"
                                    }
                                    width={320}
                                    content={
                                      <>
                                        <p className="mb-2 text-xs font-medium">
                                          {unclassified
                                            ? label
                                            : `SDG ${sdg}: ${label}`}
                                        </p>
                                        <UninfoFundingBar
                                          required={metrics.required}
                                          available={metrics.available}
                                          spent={metrics.spent}
                                          notReported={metrics.notReported}
                                          color={color}
                                          compact
                                        />
                                      </>
                                    }
                                  >
                                    <Row
                                      data-uninfo-sdg={sdgNum}
                                      tabIndex={unclassified ? 0 : undefined}
                                      {...(unclassified
                                        ? {}
                                        : rowLink(
                                            panelLink({
                                              drawer: "goal",
                                              value: String(sdg),
                                            }),
                                          ))}
                                      className={`group flex min-h-10 w-full items-center gap-2 rounded px-1 sm:min-h-7 ${unclassified ? "" : "hover:bg-muted focus-visible:outline-2 focus-visible:outline-un-blue"}`}
                                    >
                                      <span
                                        className={
                                          unclassified
                                            ? "w-28 flex-shrink-0 text-left text-xs text-gray-700"
                                            : "w-20 flex-shrink-0 truncate text-left text-xs text-gray-700 group-hover:text-un-blue group-hover:underline"
                                        }
                                        title={label}
                                      >
                                        {label}
                                      </span>
                                      {!unclassified && (
                                        <FinancialPanelGoalBadge
                                          label={String(sdg)}
                                          color={color}
                                        />
                                      )}
                                      <div className="flex flex-1 flex-col gap-px">
                                        <div style={{ width: `${barWidth}%` }}>
                                          <UninfoFundingBar
                                            required={metrics.required}
                                            available={metrics.available}
                                            spent={metrics.spent}
                                            notReported={metrics.notReported}
                                            showLabels={false}
                                            color={color}
                                          />
                                        </div>
                                      </div>
                                      <PanelLinkArrow blank={unclassified} />
                                    </Row>
                                  </Tooltip>
                                );
                              });
                            })()}
                          </div>
                        </div>
                      </>
                    )}
                  {/* Results Framework */}
                  {selectedYear === 2024 &&
                    cooperationFrameworkVisibility.results &&
                    uninfoData.framework &&
                    uninfoData.framework.length > 0 && (
                      <div className="mt-4">
                        <FinancialPanelHeading subheading>
                          Results Framework
                        </FinancialPanelHeading>
                        <div className="mt-2">
                          <p className="mb-2 text-xs text-gray-500">
                            {`Framework financials: ${uninfoData.framework_year}.`}
                          </p>
                          <ResultsFramework framework={uninfoData.framework} />
                        </div>
                      </div>
                    )}

                  {/* Top Projects */}
                  {selectedYear === 2024 &&
                    cooperationFrameworkVisibility.projects &&
                    uninfoData.projects.length > 0 && (
                      <div className="mt-4">
                        <FinancialPanelHeading subheading>
                          Projects (
                          {
                            new Set(
                              uninfoData.projects.map((project) => project.id),
                            ).size
                          }
                          )
                        </FinancialPanelHeading>
                        <div className="mt-2">
                          <p className="mb-2 text-xs text-gray-500">
                            {`Project financials: ${uninfoData.projects_year}.`}{" "}
                            Rows describe agency participation in projects.
                          </p>
                          <UninfoProjectTable
                            projects={uninfoData.projects}
                            initialLimit={5}
                          />
                        </div>
                      </div>
                    )}
                </>
              )}
            </div>
          )}
        </div>
      </FinancialDetailPanel>
    </DetailDrawer>
  );
}
