"use client";
import { ChartYearSelector } from "@/components/ChartYearSelector";
import { withStaffOrganizations } from "@/lib/personnel";
import { createUncategorizedEntity } from "@/lib/entities";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChartFrame } from "@un-eosg/ui/components/chart-frame";
import { SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { personnelAggregate } from "@/lib/sources/cebSrc";
import { ChartHeader } from "@un-eosg/ui/components/chart-header";
import { YearNotice } from "@/components/YearNotice";
import { PersonnelTreemap } from "@/components/PersonnelTreemap";
import {
  PersonnelSidebar,
  type PersonnelDetail,
} from "@/components/PersonnelSidebar";
import { loadStaticData, loadYearData } from "@/lib/data";
import { useYearRanges } from "@/lib/useYearRanges";
import { useGlobalYear } from "@/lib/globalYear";
import { useYearResource } from "@/hooks/useYearResource";
import {
  useDeepLink,
  replaceToSidebar,
  clearSidebarHash,
} from "@/hooks/useDeepLink";
import { formatPeople, type PersonnelData } from "@/lib/personnel";
import type { Entity } from "@/types";

function detailHash(detail: PersonnelDetail) {
  return `${detail.kind}|${detail.key}|${detail.scope}`;
}

export function PersonnelDashboard({
  active,
  overviewControl,
}: {
  active: boolean;
  overviewControl?: React.ReactNode;
}) {
  const years = useYearRanges().personnel;
  if (!years) throw new Error("Staff years are missing: the staff flag is off");
  const year = useGlobalYear();
  const hasYearData = years.years.includes(year);
  const headerControls = (
    <>
      {overviewControl}
      <ChartYearSelector />
    </>
  );
  const [retry, setRetry] = useState(0);
  const [detail, setDetail] = useState<PersonnelDetail | null>(null);
  const dashboard = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [previousData, setPreviousData] = useState<PersonnelData | null>(null);
  const [pending, setPending] = useDeepLink({
    hashPrefix: "personnel",
    onNavigateAway: () => setDetail(null),
  });
  const load = useCallback(
    () => loadYearData<PersonnelData>("personnel", year),
    [year],
  );
  const {
    value: data,
    loading,
    error,
  } = useYearResource<PersonnelData | null>(
    `${year}-${retry}`,
    null,
    !hasYearData,
    load,
    null,
  );
  const loadMetadata = useCallback(
    () =>
      loadStaticData<Entity[]>("entities.json").then((metadata) =>
        withStaffOrganizations(metadata, createUncategorizedEntity),
      ),
    [],
  );
  const { value: metadata } = useYearResource<Entity[] | null>(
    "personnel-metadata",
    null,
    false,
    loadMetadata,
    null,
  );
  // Keep the last data on screen while the data of a new year loads.
  if (data && data !== previousData) setPreviousData(data);
  const displayedData = data ?? previousData;
  const total = data?.total ?? null;
  const close = () => {
    setDetail(null);
    setPending(null);
    clearSidebarHash();
  };
  const open = (next: PersonnelDetail) => {
    if (!detail && document.activeElement instanceof HTMLElement)
      opener.current = document.activeElement;
    setDetail(next);
    replaceToSidebar("personnel", detailHash(next));
  };
  useEffect(() => {
    if (!active || !pending) return;
    const frame = requestAnimationFrame(() => {
      const [kind, key, scope] = pending.split("|");
      if ((kind !== "org" && kind !== "entity") || !key || !scope) {
        clearSidebarHash();
        setDetail(null);
        setPending(null);
        return;
      }
      // Without staff data for the year, the panel opens with a year notice.
      if (!hasYearData) {
        setDetail({ kind, key, scope });
        setPending(null);
        return;
      }
      if (!data) return;
      const validScope =
        scope === "all" ||
        data.organizations.some((item) => item.org === scope);
      const valid =
        validScope &&
        (kind === "org"
          ? data.organizations.some((item) => item.org === key)
          : data.organizations
              .find((item) => item.sourceOrg === "UN")
              ?.entities.some((item) => item.entity === key) === true &&
            (scope === "all" || scope === "UN Secretariat"));
      if (valid) {
        setDetail({ kind, key, scope });
      } else {
        clearSidebarHash();
        setDetail(null);
      }
      setPending(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [pending, setPending, data, active, hasYearData]);
  const sidebar = active && detail && (
    <PersonnelSidebar
      data={hasYearData ? displayedData : null}
      loading={loading}
      error={error}
      onRetry={() => setRetry((value) => value + 1)}
      detail={detail}
      years={years.years}
      onClose={close}
      restoreFocusRef={opener}
      onOpenSecretariat={() =>
        open({
          kind: "org",
          key: "UN Secretariat",
          scope: detail.scope,
        })
      }
    />
  );
  if (!hasYearData)
    return (
      <div data-testid="personnel-dashboard">
        <ChartFrame header={<ChartHeader controls={headerControls} />}>
          <YearNotice year={year} years={years.years} what="Staff data" />
        </ChartFrame>
        {sidebar}
      </div>
    );
  return (
    <div
      ref={dashboard}
      tabIndex={-1}
      className="space-y-12"
      style={{ overflowAnchor: "none" }}
      data-testid="personnel-dashboard"
    >
      {(!displayedData || loading || error) && (
        <div className="space-y-3">
          <ChartFrame
            header={
              <ChartHeader
                controls={headerControls}
                summaries={[
                  {
                    key: "staff",
                    label: `Staff at 31 December ${year}`,
                    value:
                      total === null ? (
                        error ? (
                          "Unavailable"
                        ) : (
                          "Loading…"
                        )
                      ) : (
                        <SrcAggregate
                          partsId={partsId("ceb-personnel", year)}
                          from={`CEB HR organization.csv → personnel-${year}.json · total`}
                          build={() => personnelAggregate(data!)}
                        >
                          {formatPeople(total)}
                        </SrcAggregate>
                      ),
                  },
                ]}
              />
            }
          >
            <span className="sr-only">Staff at 31 December {year}.</span>
          </ChartFrame>
        </div>
      )}
      {loading && !displayedData ? (
        <div
          role="status"
          className="flex min-h-96 items-center justify-center text-sm text-gray-600"
        >
          Loading CEB personnel data for {year}…
        </div>
      ) : error && !displayedData ? (
        <div role="alert" className="py-12 text-sm">
          Personnel data could not be loaded for {year}.{" "}
          <button
            type="button"
            className="underline"
            onClick={() => setRetry((value) => value + 1)}
          >
            Try again
          </button>
        </div>
      ) : null}
      {displayedData && (
        <div className="relative">
          {loading && (
            <div role="status" className="absolute inset-0 z-10 bg-white/70">
              <p className="sticky top-40 py-6 text-center text-sm text-gray-600">
                Loading CEB personnel data for {year}…
              </p>
            </div>
          )}
          {error && (
            <div role="alert" className="absolute inset-0 z-10 bg-white">
              <p className="sticky top-40 py-6 text-center text-sm text-gray-600">
                Personnel data could not be loaded for {year}.{" "}
                <button
                  type="button"
                  className="underline"
                  onClick={() => setRetry((value) => value + 1)}
                >
                  Try again
                </button>
              </p>
            </div>
          )}
          <div
            className="space-y-12"
            style={{ visibility: error ? "hidden" : undefined }}
            inert={loading || error}
            aria-hidden={loading || error}
          >
            <PersonnelTreemap
              controls={headerControls}
              data={displayedData}
              metadata={metadata ?? []}
              onOpen={(key) => open({ kind: "org", key, scope: "all" })}
              onOpenEntity={(key) =>
                open({ kind: "entity", key, scope: "all" })
              }
            />
          </div>
          {sidebar}
        </div>
      )}
    </div>
  );
}
