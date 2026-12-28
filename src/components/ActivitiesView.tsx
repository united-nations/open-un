"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { Button } from "@un-eosg/ui/components/button";
import { X } from "lucide-react";
import { BinaryToggle } from "@un-eosg/ui/components/binary-toggle";
import { Chip } from "@un-eosg/ui/components/chip";
import { EntitySelect } from "@un-eosg/ui/components/entity-select";
import { SearchInput } from "@un-eosg/ui/components/search-input";
import { typography } from "@un-eosg/ui/typography";
import { ActivitySidebar } from "@/components/ActivitySidebar";
import { ChartYearSelector } from "@/components/ChartYearSelector";
import {
  ChartHeading,
  GroupHeading,
  SectionHeading,
} from "@/components/ContentHeading";
import { FinancialFlowColumnSelect } from "@/components/FinancialFlowColumnSelect";
import { RankedDetailList } from "@/components/RankedDetailList";
import { YearNotice } from "@/components/YearNotice";
import {
  clearSidebarHash,
  navigateToSidebar,
  useDeepLink,
} from "@/hooks/useDeepLink";
import {
  useActivitiesYear,
  useActivityFilters,
  useRouterFilterChanges,
} from "@/hooks/useIatiActivities";
import { rowLink, usePanelLink } from "@/hooks/usePanelLink";
import { DRAWERS } from "@/lib/deepLinks";
import { formatBudget } from "@/lib/entities";
import { SHOW_UNINFO } from "@/lib/featureFlags";
import { setGlobalYear, useGlobalYear } from "@/lib/globalYear";
import {
  countriesInSearch,
  filterActivities,
  hasActivityFilter,
  mainSector,
  NO_ACTIVITY_FILTERS,
  sectorShare,
  sumBy,
  type ActivitiesYear,
  type ActivityFilters,
  type ActivityRow,
  type ActivitySectors,
} from "@/lib/iatiActivities";
import { regionStyles } from "@/lib/regionGroupings";
import { useYearRanges } from "@/lib/useYearRanges";
import { formatPercent } from "@un-eosg/ui/format-budget";

const BAR_COLOR = "var(--color-un-blue)";
/** More rows than a reader pages through; a search narrows longer lists. */
const MAX_ROWS = 300;
const ALL = "all";
const NO_COUNTRY = "More than one country, or none given";

type SetFilters = ReturnType<typeof useActivityFilters>[1];

const activityCount = (count: number) =>
  `${count.toLocaleString("en-US")} ${count === 1 ? "activity" : "activities"}`;

export function ActivitiesView({
  organizationNames,
}: {
  /** Full names by abbreviation. */
  organizationNames: Record<string, string>;
}) {
  const year = useGlobalYear();
  const years = useYearRanges().iatiActivities?.years ?? [];
  const { value: data, error, available } = useActivitiesYear(year);
  const [activity, setActivity] = useDeepLink({
    hashPrefix: "activity",
    onNavigateAway: (): void => setActivity(null),
  });
  return (
    // The wrapper is there before the data: an open panel looks for it.
    <div id="activities" className="scroll-mt-24">
      <Suspense fallback={null}>
        <FollowRouter />
      </Suspense>
      {!available ? (
        <YearNotice year={year} years={years} what="Activity data" />
      ) : data ? (
        <Activities
          data={data}
          organizationNames={organizationNames}
          selected={activity}
        />
      ) : (
        <p role="status" className="min-h-96 py-12 text-sm text-gray-500">
          {error
            ? "Activity data could not be loaded. Please reload to try again."
            : "Loading activities…"}
        </p>
      )}
      {activity && (
        <div className="contents" data-panel-owner="activities">
          <ActivitySidebar
            key={activity}
            id={activity}
            countries={data?.countries ?? []}
            organizationNames={organizationNames}
            onClose={() => {
              setActivity(null);
              clearSidebarHash();
            }}
          />
        </div>
      )}
    </div>
  );
}

function Activities({
  data,
  organizationNames,
  selected,
}: {
  data: ActivitiesYear;
  organizationNames: Record<string, string>;
  selected: string | null;
}) {
  const [inUrl, setFilters] = useActivityFilters();
  // An unknown code in the address counts as no filter.
  const filters = {
    ...inUrl,
    country: data.countries.some(([iso3]) => iso3 === inUrl.country)
      ? inUrl.country
      : "",
    organization: data.organizations.some(
      ({ name }) => name === inUrl.organization,
    )
      ? inUrl.organization
      : "",
    sector: data.sectors[inUrl.sector] ? inUrl.sector : "",
  };
  const count = useRef<HTMLParagraphElement>(null);
  const start = (change: Partial<ActivityFilters>) => {
    setFilters(change);
    // The choice can be far down the page; the list starts at the top.
    requestAnimationFrame(() => {
      document
        .getElementById("activities")
        ?.scrollIntoView({ block: "start", behavior: "instant" });
      count.current?.focus({ preventScroll: true });
    });
  };
  return (
    <div className="space-y-6">
      <Filters data={data} filters={filters} setFilters={setFilters} />
      {hasActivityFilter(filters) ? (
        <Results
          data={data}
          filters={filters}
          setFilters={setFilters}
          organizationNames={organizationNames}
          selected={selected}
          countRef={count}
        />
      ) : (
        <Start
          data={data}
          onChoose={start}
          organizationNames={organizationNames}
        />
      )}
    </div>
  );
}

/** Typing shows at once and reaches the URL, and with it the list, after a pause. */
/** In its own boundary: the static export cannot render the URL query. */
function FollowRouter() {
  useRouterFilterChanges();
  return null;
}

function useSearchDraft(value: string, commit: (value: string) => void) {
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const change = (next: string, delay = 250) => {
    if (timer.current) clearTimeout(timer.current);
    setDraft(next);
    timer.current = setTimeout(() => {
      commit(next);
      setDraft(null);
    }, delay);
  };
  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    setDraft(null);
  };
  return [draft ?? value, change, cancel] as const;
}

function Filters({
  data,
  filters,
  setFilters,
}: {
  data: ActivitiesYear;
  filters: ActivityFilters;
  setFilters: SetFilters;
}) {
  const [search, setSearch, cancelSearch] = useSearchDraft(filters.q, (q) =>
    setFilters({ q }, { history: "replace" }),
  );
  // Another filter takes the text typed so far with it.
  const choose = (change: Partial<ActivityFilters>) => {
    cancelSearch();
    setFilters({ q: search, ...change });
  };
  const remove = (change: Partial<ActivityFilters>) => {
    choose(change);
    // The removed chip had the focus.
    document.getElementById("activity-search")?.focus({ preventScroll: true });
  };
  const countryName = nameOfCountry(data, filters.country);
  const chips: { label: string; clear: Partial<ActivityFilters> }[] = [
    ...(filters.q.trim()
      ? [{ label: `“${filters.q.trim()}”`, clear: { q: "" } }]
      : []),
    ...(filters.country
      ? [{ label: countryName, clear: { country: "" } }]
      : []),
    ...(filters.organization
      ? [{ label: filters.organization, clear: { organization: "" } }]
      : []),
    ...(filters.sector
      ? [
          {
            label: data.sectors[filters.sector] ?? filters.sector,
            clear: { sector: "" },
          },
        ]
      : []),
  ];
  return (
    <div role="search" aria-label="Activities" className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor="activity-search"
            className={`${typography.label} mb-2 block`}
          >
            Search activities
          </label>
          <SearchInput
            id="activity-search"
            aria-label="Search activities"
            placeholder="Title, country or activity number"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
            showClear
            onClear={() => setSearch("", 0)}
          />
        </div>
        <EntitySelect
          id="activity-country"
          value={filters.country ? countryName : ""}
          onChange={(name) => {
            const match = data.countries.find((row) => row[1] === name);
            if (match) choose({ country: match[0] });
          }}
          entities={data.countries.map(([, name]) => ({ entity: name }))}
          labels={{
            input: "Country or area",
            placeholder: "Choose a country or area",
            empty: "No country or area with this name.",
            custom: (value) => value,
          }}
          allowCustom={false}
          className="[&_input]:h-9 [&_input]:w-full"
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <FinancialFlowColumnSelect
          label="Organization"
          showLabel
          value={filters.organization || ALL}
          options={[
            { value: ALL, label: "All six" },
            ...data.organizations.map(({ name }) => ({
              value: name,
              label: name,
            })),
          ]}
          onChange={(value) =>
            choose({ organization: value === ALL ? "" : value })
          }
        />
        <FinancialFlowColumnSelect
          label="Sector"
          showLabel
          value={filters.sector || ALL}
          options={[
            { value: ALL, label: "All" },
            ...Object.entries(data.sectors).map(([value, label]) => ({
              value,
              label,
            })),
          ]}
          onChange={(value) => choose({ sector: value === ALL ? "" : value })}
        />
        <div className="ms-auto">
          <ChartYearSelector />
        </div>
      </div>
      {chips.length > 0 && (
        <ul
          aria-label="Selected filters"
          className="flex flex-wrap items-center gap-2"
        >
          {chips.map(({ label, clear }) => (
            <li key={Object.keys(clear)[0]} className="min-w-0">
              <Chip
                tone="selected"
                onClick={() => remove(clear)}
                aria-label={`Remove filter: ${label}`}
              >
                <span className="min-w-0 truncate">{label}</span>
                <X aria-hidden="true" className="size-3 self-center" />
              </Chip>
            </li>
          ))}
          {chips.length > 1 && (
            <li>
              <button
                type="button"
                onClick={() => remove(NO_ACTIVITY_FILTERS)}
                className="min-h-9 text-xs text-gray-600 underline hover:text-gray-900"
              >
                Clear all
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

/** The largest sector of a row, or its share in the sector filter. */
function sectorLabel(
  data: ActivitiesYear,
  sectors: ActivitySectors,
  filter: string,
): string {
  if (!filter) return data.sectors[mainSector(sectors)];
  const share = sectorShare(sectors, filter);
  return share >= 99.95
    ? data.sectors[filter]
    : `${data.sectors[filter]} ${formatPercent(share)}`;
}

function nameOfCountry(data: ActivitiesYear, iso3: string): string {
  return data.countries.find((row) => row[0] === iso3)?.[1] ?? iso3;
}

/** Without filters: the organizations and the countries to start from. */
function Start({
  data,
  onChoose,
  organizationNames,
}: {
  data: ActivitiesYear;
  onChoose: (change: Partial<ActivityFilters>) => void;
  organizationNames: Record<string, string>;
}) {
  const withActivities = new Set(data.activities.map((row) => row[3]));
  const regions = Object.entries(regionStyles)
    .sort((a, b) => a[1].order - b[1].order)
    .map(([key, { label }]) => ({
      key,
      label,
      countries: data.countries.filter(
        ([iso3, , region]) => region === key && withActivities.has(iso3),
      ),
    }))
    .filter(({ countries }) => countries.length);
  return (
    <div className="space-y-10">
      <section className="space-y-3">
        <SectionHeading>Six organizations</SectionHeading>
        <p className="max-w-3xl text-sm leading-relaxed text-gray-600">
          Each organization decides what it publishes as one activity. Numbers
          of activities and amounts per activity cannot be compared between
          organizations.
        </p>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {data.organizations.map(({ name, unit }) => (
            <li key={name}>
              <button
                type="button"
                onClick={() => onChoose({ organization: name })}
                className="flex h-full min-h-12 w-full cursor-pointer flex-col bg-gray-100 px-3 py-2 text-start text-sm text-gray-800 transition-colors hover:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-un-blue"
              >
                <span className="font-semibold">
                  {organizationNames[name] ?? name} ({name})
                </span>
                <span className="mt-0.5 text-gray-600">
                  One activity is {unit}.
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-5">
        <SectionHeading>Countries and areas</SectionHeading>
        {regions.map(({ key, label, countries }) => (
          <section key={key} className="space-y-2">
            <GroupHeading>{label}</GroupHeading>
            <ul className="columns-2 gap-x-6 sm:columns-3 lg:columns-4">
              {countries.map(([iso3, name]) => (
                <li key={iso3} className="break-inside-avoid">
                  <button
                    type="button"
                    onClick={() => onChoose({ country: iso3 })}
                    className="min-h-9 cursor-pointer text-start text-sm text-un-blue-text hover:underline focus-visible:outline-2 focus-visible:outline-un-blue sm:min-h-7"
                  >
                    {name}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </section>
    </div>
  );
}

function Results({
  data,
  filters,
  setFilters,
  organizationNames,
  selected,
  countRef,
}: {
  data: ActivitiesYear;
  filters: ActivityFilters;
  setFilters: SetFilters;
  organizationNames: Record<string, string>;
  selected: string | null;
  countRef: React.RefObject<HTMLParagraphElement | null>;
}) {
  const otherYears = (useYearRanges().iatiActivities?.years ?? []).filter(
    (item) => item !== data.year,
  );
  const panelLink = usePanelLink();
  const { rows, hiddenSupport } = filterActivities(data, filters);
  const countryName = nameOfCountry(data, filters.country);
  const gaps = (
    filters.country ? [filters.country] : countriesInSearch(data, filters.q)
  )
    .map((iso3) => ({
      iso3,
      names: (data.gaps[iso3] ?? []).filter(
        (name) => !filters.organization || name === filters.organization,
      ),
    }))
    .filter(({ names }) => names.length);
  const negative = rows.some((row) => row[5] < 0);
  const groups = data.organizations
    .map((organization, index) => ({
      ...organization,
      rows: rows.filter((row) => row[2] === index),
    }))
    .filter((group) => group.rows.length)
    .sort((a, b) => a.name.localeCompare(b.name));
  const supportToggle = hiddenSupport > 0 || filters.support;
  return (
    <div className="space-y-8">
      <div className="space-y-2 text-sm text-gray-700">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <p
            ref={countRef}
            role="status"
            tabIndex={-1}
            className="font-medium text-gray-900 outline-none"
          >
            {rows.length
              ? `${activityCount(rows.length)} with expenditure in ${data.year}`
              : `No activities with expenditure in ${data.year} match.`}
          </p>
          {supportToggle && (
            <BinaryToggle
              label="Include programme support and administration"
              options={[
                { value: "without", label: "" },
                {
                  value: "with",
                  label: `Include programme support and administration${hiddenSupport ? ` (${hiddenSupport.toLocaleString("en-US")})` : ""}`,
                },
              ]}
              value={filters.support ? "with" : "without"}
              onValueChange={(value) =>
                setFilters(
                  { support: value === "with" },
                  { history: "replace" },
                )
              }
            />
          )}
        </div>
        {!rows.length && (
          <div className="flex flex-wrap gap-2 py-2">
            {otherYears.map((year) => (
              <Button
                key={year}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setGlobalYear(year)}
              >
                Search {year}
              </Button>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setFilters(NO_ACTIVITY_FILTERS)}
            >
              Remove filters
            </Button>
          </div>
        )}
        {filters.q.trim() && (
          <p>
            The search covers titles and countries, not descriptions. Titles are
            in English, French, Spanish and other languages.
          </p>
        )}
        {gaps.map(({ iso3, names }) => (
          <p key={iso3}>
            {names.join(" and ")} published little or no activity data for{" "}
            {nameOfCountry(data, iso3)} in {data.year}.
          </p>
        ))}
        {filters.sector && rows.length > 0 && (
          <p>
            The list gives the full amount of each activity that includes this
            sector.
          </p>
        )}
        {negative && (
          <p>
            A negative amount means that corrections of earlier expenditure were
            larger than new expenditure.
          </p>
        )}
        {filters.country && (
          <p>
            These six organizations are part of the UN System in {countryName}.
            For all organizations, see{" "}
            <a
              {...rowLink(
                panelLink({ drawer: "country", value: filters.country }),
              )}
              className="text-un-blue-text underline underline-offset-2"
            >
              total expenditure in {countryName}
            </a>
            .
            {SHOW_UNINFO &&
              " UN country teams also report projects in UNINFO. The two lists overlap."}
          </p>
        )}
      </div>
      {filters.organization && rows.length > 0 && (
        <Breakdowns
          data={data}
          filters={filters}
          rows={rows}
          set={setFilters}
        />
      )}
      {groups.map((group) => (
        <section key={group.name} className="space-y-3">
          <div>
            <ChartHeading>
              {organizationNames[group.name] ?? group.name} ({group.name})
            </ChartHeading>
            <p className="text-sm text-gray-600">
              {activityCount(group.rows.length)}. One activity is {group.unit}.
            </p>
          </div>
          <RankedDetailList
            key={JSON.stringify([data.year, filters])}
            label={`${group.name}: activities by expenditure`}
            pageSize={filters.organization ? 20 : 5}
            items={group.rows
              .slice(0, MAX_ROWS)
              .map(([id, title, , iso3, sectors, amount, , ended]) => ({
                id,
                label: title,
                description: [
                  filters.country
                    ? null
                    : iso3
                      ? nameOfCountry(data, iso3)
                      : NO_COUNTRY,
                  sectorLabel(data, sectors, filters.sector),
                  ended ? `End date ${ended}` : null,
                ]
                  .filter(Boolean)
                  .join(" · "),
                value: formatBudget(amount),
                amount,
                color: BAR_COLOR,
                selected: id === selected,
                onOpen: () => navigateToSidebar(DRAWERS.activity.hash, id),
              }))}
          />
          {group.rows.length > MAX_ROWS && (
            <p className="text-sm text-gray-600">
              The list holds the {MAX_ROWS} largest of{" "}
              {activityCount(group.rows.length)}. Use the search or a filter to
              find others.
            </p>
          )}
        </section>
      ))}
    </div>
  );
}

/** Expenditure by country and by sector: within one organization only. */
function Breakdowns({
  data,
  filters,
  rows,
  set,
}: {
  data: ActivitiesYear;
  filters: ActivityFilters;
  rows: readonly ActivityRow[];
  set: SetFilters;
}) {
  const scope = filters.support
    ? ""
    : " Without programme support and administration.";
  const breakdown = (
    key: "country" | "sector",
    nameOf: (id: string) => string,
  ) => (
    <section className="min-w-0 space-y-3">
      <div>
        <ChartHeading>
          {filters.organization} expenditure by {key}
        </ChartHeading>
        <p className="text-sm text-gray-600">
          {key === "sector"
            ? `Split by the sector shares that ${filters.organization} publishes, ${data.year}.`
            : filters.sector
              ? `${data.sectors[filters.sector]} only, ${data.year}.`
              : `In the listed activities, ${data.year}.`}
          {scope}
        </p>
      </div>
      <RankedDetailList
        label={`${filters.organization}: expenditure by ${key}`}
        pageSize={8}
        items={sumBy(rows, key, filters.sector).map(([id, amount]) => ({
          id: id || "none",
          label: nameOf(id),
          value: formatBudget(amount),
          amount,
          color: BAR_COLOR,
          onOpen: id ? () => set({ [key]: id }) : undefined,
        }))}
      />
    </section>
  );
  if (filters.country && filters.sector) return null;
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      {!filters.country &&
        breakdown("country", (id) =>
          id ? nameOfCountry(data, id) : NO_COUNTRY,
        )}
      {!filters.sector && breakdown("sector", (id) => data.sectors[id] ?? id)}
    </div>
  );
}
