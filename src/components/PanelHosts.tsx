"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect } from "react";
import { releaseSidePanelSpace } from "@un-eosg/ui/components/detail-drawer";
import { PanelNotFound } from "@/components/PanelNotFound";
import { ContributorSidebar } from "@/components/ContributorSidebar";
import { CountrySidebar } from "@/components/CountrySidebar";
import { EntitySidebar } from "@/components/EntitySidebar";
import { FunctionSidebar } from "@/components/FunctionsChart";
import SDGModal from "@/components/SDGModal";
import { clearSidebarHash, useDeepLink } from "@/hooks/useDeepLink";
import { useFunctionExpenses } from "@/hooks/useFunctionExpenses";
import { useYearResource } from "@/hooks/useYearResource";
import {
  isGovernmentDonor,
  type Contributor,
  type ContributorData,
} from "@/lib/contributors";
import { loadStaticData, loadYearData } from "@/lib/data";
import { useGlobalYear } from "@/lib/globalYear";
import {
  createUncategorizedEntity,
  normalizeEntityForDisplay,
} from "@/lib/entities";
import { FUNCTIONS_CHART, UN_FUNCTIONS } from "@/lib/functions";
import { CEB_ASSESSMENTS_HASH } from "@/lib/cebAssessments";
import { getSDGColor, getSDGDetail, type SDG } from "@/lib/sdgs";
import { useYearRanges } from "@/lib/useYearRanges";
import type { Entity } from "@/types";

type PanelKind =
  | "entity"
  | "donor"
  | "assessment"
  | "sdg"
  | "function"
  | "country";

/**
 * The page that opens each panel kind itself. Elsewhere in the UN System
 * section, PanelHosts opens it, so a link from one panel to another keeps
 * the reader on the page they are on.
 */
const OWNERS: Record<string, readonly PanelKind[]> = {
  "/system": ["entity"],
  "/system/organizations": ["entity"],
  "/system/contributors": ["donor", "assessment"],
  "/system/contributors/assessments": ["entity", "assessment"],
  "/system/goals": ["sdg"],
  "/system/functions": ["function"],
  "/system/locations": ["country"],
};

function useHostLink(kind: PanelKind) {
  const [link, setLink] = useDeepLink({
    hashPrefix: kind === "assessment" ? CEB_ASSESSMENTS_HASH : kind,
  });
  const close = useCallback(() => {
    setLink(null);
    clearSidebarHash();
  }, [setLink]);
  return { link, close, setLink };
}

function LoadError({ what }: { what: string }) {
  // No panel opens: a panel switch that waited for one ends.
  useEffect(() => releaseSidePanelSpace(), []);
  return (
    <p
      role="alert"
      className="fixed right-4 bottom-4 z-50 rounded border border-gray-200 bg-white p-3 text-sm shadow"
    >
      {what} details could not be loaded.
    </p>
  );
}

function EntityHost() {
  const { link, close } = useHostLink("entity");
  const name = link ?? "";
  const ranges = useYearRanges();
  const latest = Math.max(...ranges.entitySpending.years);
  // As on the Organizations page: an organization of the directory, or one
  // with reported expenditure (latest year) outside it; else not in the data.
  const load = useCallback(async (): Promise<Entity | null> => {
    const directory = await loadStaticData<Entity[]>("entities.json");
    const listed = directory.find(({ entity }) => entity === name);
    if (listed) return normalizeEntityForDisplay(listed);
    const expenditure = await loadYearData<{ entity: string }[]>(
      "entity-spending",
      latest,
    );
    return expenditure.some(({ entity }) => entity === name)
      ? normalizeEntityForDisplay(createUncategorizedEntity(name))
      : null;
  }, [name, latest]);
  const {
    value: entity,
    error,
    loading,
  } = useYearResource<Entity | null>(name, null, !name, load, null);
  if (error) return <LoadError what="Organization" />;
  if (name && !loading && !entity)
    return <PanelNotFound value={name} what="organization" onClose={close} />;
  if (!name || !entity) return null;
  return <EntitySidebar key={name} entity={entity} onClose={close} />;
}

function DonorHost() {
  const ranges = useYearRanges();
  const { link, close } = useHostLink("donor");
  const name = link ?? "";
  // Only the contributor's identity is read here; the panel loads the data
  // of the page year itself. The identity comes from the page year, else
  // from the latest year.
  const pageYear = useGlobalYear();
  const latest = Math.max(...ranges.donors.years);
  const year = ranges.donors.years.includes(pageYear) ? pageYear : latest;
  const load = useCallback(async (): Promise<Contributor | null> => {
    const find = async (dataYear: number) => {
      const data = await loadYearData<Record<string, ContributorData>>(
        "donors",
        dataYear,
      );
      return Object.hasOwn(data, name) ? data[name] : undefined;
    };
    const info =
      (await find(year)) ?? (year === latest ? undefined : await find(latest));
    if (!info) return null;
    return {
      ...info,
      name,
      category:
        info.category ||
        (isGovernmentDonor(info.status) ? "Government" : "Non-Government"),
    };
  }, [name, year, latest]);
  const {
    value: contributor,
    error,
    loading,
  } = useYearResource<Contributor | null>(name, null, !name, load, null);
  if (error) return <LoadError what="Contributor" />;
  if (name && !loading && !contributor)
    return <PanelNotFound value={name} what="contributor" onClose={close} />;
  if (!name || !contributor) return null;
  return (
    <ContributorSidebar key={name} contributor={contributor} onClose={close} />
  );
}

/**
 * A contributor of the assessed contributions (an organization's "By
 * contributor" rows link here by assessment id), as on Assessed
 * Contributions: the combined contributor panel at its assessments.
 */
function AssessmentHost() {
  const { link, close } = useHostLink("assessment");
  if (!link) return null;
  return (
    <ContributorSidebar
      key={`assessment:${link}`}
      assessmentId={link}
      initialSection="assessments"
      onClose={close}
    />
  );
}

function GoalHost() {
  const { link, close } = useHostLink("sdg");
  const number = link ? Number(link) : NaN;
  const load = useCallback(() => loadStaticData<SDG[]>("sdgs.json"), []);
  const { value: goals, error } = useYearResource<SDG[] | null>(
    "sdgs",
    null,
    Number.isNaN(number),
    load,
    null,
  );
  const sdg =
    goals && !Number.isNaN(number) ? getSDGDetail(number, goals) : undefined;
  if (error) return <LoadError what="Goal" />;
  if (link !== null && (Number.isNaN(number) || (goals !== null && !sdg)))
    return <PanelNotFound value={link} what="goal" onClose={close} />;
  if (!sdg) return null;
  return (
    <SDGModal
      key={sdg.number}
      sdg={sdg}
      color={getSDGColor(sdg.number)}
      onClose={close}
    />
  );
}

function FunctionHost() {
  const { data, error } = useFunctionExpenses();
  const { link, close } = useHostLink("function");
  const definition = UN_FUNCTIONS.find((item) => item.key === link);
  if (error && link) return <LoadError what="Function" />;
  if (link !== null && !definition)
    return <PanelNotFound value={link} what="function" onClose={close} />;
  if (!link || !data) return null;
  if (!definition) return null;
  return (
    <FunctionSidebar
      key={definition.key}
      functionKey={definition.key}
      data={data}
      onClose={close}
    />
  );
}

function CountryHost() {
  const ranges = useYearRanges();
  const { link, close } = useHostLink("country");
  const iso3 = link ?? "";
  // Only the country's name is read here; the panel loads the data of the
  // page year itself. The name comes from the page year, else from the
  // latest year.
  const pageYear = useGlobalYear();
  const latest = Math.max(...ranges.countryExpenses.years);
  const year = ranges.countryExpenses.years.includes(pageYear)
    ? pageYear
    : latest;
  const load = useCallback(async () => {
    const find = async (dataYear: number) =>
      (
        await loadYearData<{ iso3: string; name: string }[]>(
          "country-expenses",
          dataYear,
        )
      ).find((row) => row.iso3 === iso3);
    const row =
      (await find(year)) ?? (year === latest ? undefined : await find(latest));
    return row ? { iso3: row.iso3, name: row.name } : null;
  }, [iso3, year, latest]);
  const {
    value: country,
    error,
    loading,
  } = useYearResource<{ iso3: string; name: string } | null>(
    iso3,
    null,
    !iso3,
    load,
    null,
  );
  if (error) return <LoadError what="Country" />;
  if (iso3 && !loading && !country)
    return <PanelNotFound value={iso3} what="location" onClose={close} />;
  if (!iso3 || !country) return null;
  return <CountrySidebar key={iso3} country={country} onClose={close} />;
}

/** Opens linked panels in place on every UN System page (see OWNERS). */
export function PanelHosts() {
  const path = usePathname().replace(/\/+$/, "") || "/";
  const owned = OWNERS[path] ?? [];
  return (
    // The tiles of the Functions chart open organization panels from here, so
    // that chart owns them (see DetailDrawer). Elsewhere, no chart does.
    <div
      className="contents"
      data-panel-owner={
        path === "/system/functions" ? FUNCTIONS_CHART : undefined
      }
    >
      {!owned.includes("entity") && <EntityHost />}
      {!owned.includes("donor") && <DonorHost />}
      {!owned.includes("assessment") && <AssessmentHost />}
      {!owned.includes("sdg") && <GoalHost />}
      {!owned.includes("function") && <FunctionHost />}
      {!owned.includes("country") && <CountryHost />}
    </div>
  );
}
