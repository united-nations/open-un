"use client";

import { useCallback, useEffect } from "react";
import { ContributorSidebar } from "@/components/ContributorSidebar";
import { EntitySidebar } from "@/components/EntitySidebar";
import { clearSidebarHash, useDeepLink } from "@/hooks/useDeepLink";
import { useYearResource } from "@/hooks/useYearResource";
import {
  CEB_ASSESSMENTS_CHART,
  CEB_ASSESSMENTS_HASH,
  CEB_OUTSTANDING_CHART,
  includeAssessmentOrganization,
  loadCebAssessments,
} from "@/lib/cebAssessments";
import { loadCebAssessmentOutstanding } from "@/lib/cebAssessmentOutstanding";
import { loadStaticData } from "@/lib/data";
import { SYSTEM_ASSESSMENTS_PATH } from "@/lib/navigation";
import {
  createUncategorizedEntity,
  normalizeEntityForDisplay,
} from "@/lib/entities";
import { useYearRanges } from "@/lib/useYearRanges";
import type { Entity } from "@/types";

type Selection =
  | { kind: "contributor"; id: string }
  /** `assessed`: the organization has assessments, so its panel opens there. */
  | { kind: "entity"; entity: Entity; assessed: boolean };

/** An organization from the directory, for its panel. */
async function directoryEntity(id: string): Promise<Entity> {
  // A failed load is an error of the panel, not an unknown organization.
  const directory = await loadStaticData<Entity[]>("entities.json");
  return normalizeEntityForDisplay(
    directory.find(({ entity }) => entity === id) ??
      createUncategorizedEntity(id),
  );
}

/** Use the existing detail panels in the Assessed Contributions view. */
export function CebAssessmentSidebars() {
  const ranges = useYearRanges();
  const [contributorLink, setContributorLink] = useDeepLink({
    hashPrefix: CEB_ASSESSMENTS_HASH,
  });
  const [entityLink, setEntityLink] = useDeepLink({ hashPrefix: "entity" });
  const kind = contributorLink ? "contributor" : entityLink ? "entity" : null;
  // `id`, or `id@outstanding` for an organization's outstanding balances.
  const [id, section] = (contributorLink ?? entityLink ?? "").split("@");
  const load = useCallback(async (): Promise<Selection | null> => {
    if (!kind || !id) return null;
    // Links from other panels (a contributor's organizations, a country's
    // organizations) also name organizations without assessments: they open
    // the usual organization panel, as on the other System pages.
    if (kind === "entity" && !includeAssessmentOrganization(id))
      return { kind, entity: await directoryEntity(id), assessed: false };
    const [annualResult, balanceResult] = await Promise.all([
      Promise.allSettled(ranges.cebAssessments.years.map(loadCebAssessments)),
      Promise.allSettled(
        kind === "entity"
          ? ranges.cebAssessmentOutstanding.years.map(
              loadCebAssessmentOutstanding,
            )
          : [],
      ),
    ]);
    const annual = annualResult.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    );
    const balance = balanceResult.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    );
    const failed = [...annualResult, ...balanceResult].some(
      (result) => result.status === "rejected",
    );
    if (kind === "contributor") {
      if (
        annual.some(({ contributors }) =>
          contributors.some((row) => row.id === id),
        )
      )
        return { kind, id };
      if (failed) throw new Error("Assessment details could not be loaded.");
      return null;
    }
    const present =
      annual.some(({ contributors }) =>
        contributors.some(({ rows }) => rows.some(([entity]) => entity === id)),
      ) ||
      balance.some(({ organizations }) =>
        organizations.some(({ entity }) => entity === id),
      );
    if (!present && failed)
      throw new Error("Organization details could not be loaded.");
    return { kind, entity: await directoryEntity(id), assessed: present };
  }, [
    kind,
    id,
    ranges.cebAssessments.years,
    ranges.cebAssessmentOutstanding.years,
  ]);
  const { value, loading, error } = useYearResource<Selection | null>(
    `${kind}:${id}`,
    null,
    !kind,
    load,
    null,
  );
  const close = useCallback(() => {
    setContributorLink(null);
    setEntityLink(null);
    clearSidebarHash();
  }, [setContributorLink, setEntityLink]);
  useEffect(() => {
    if (!kind || loading || error || value) return;
    const expected = contributorLink ?? entityLink;
    const prefix = `#${kind === "contributor" ? CEB_ASSESSMENTS_HASH : "entity"}=`;
    const timer = window.setTimeout(() => {
      // A stale lookup must not clear a link on a page the user just opened.
      if (
        window.location.pathname
          .replace(/\/+$/, "")
          .endsWith(SYSTEM_ASSESSMENTS_PATH) &&
        window.location.hash.startsWith(prefix) &&
        decodeURIComponent(window.location.hash.slice(prefix.length)) ===
          expected
      )
        close();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [kind, loading, error, value, close, contributorLink, entityLink]);
  return (
    // The panels belong to the chart they open from (see DetailDrawer).
    <div
      className="contents"
      data-panel-owner={
        section === "outstanding"
          ? CEB_OUTSTANDING_CHART
          : CEB_ASSESSMENTS_CHART
      }
    >
      {loading && kind && (
        <span className="sr-only" role="status">
          Loading details…
        </span>
      )}
      {error && (
        <p
          role="alert"
          className="fixed right-4 bottom-4 z-50 rounded border border-gray-200 bg-white p-3 text-sm shadow"
        >
          Details could not be loaded.
        </p>
      )}
      {value?.kind === "contributor" && (
        <ContributorSidebar
          key={`contributor:${value.id}`}
          assessmentId={value.id}
          initialSection="assessments"
          onClose={close}
        />
      )}
      {value?.kind === "entity" && (
        <EntitySidebar
          key={`entity:${value.entity.entity}:${value.assessed ? (section ?? "assessments") : "all"}`}
          entity={value.entity}
          initialSection={
            !value.assessed
              ? undefined
              : section === "outstanding"
                ? "outstanding"
                : "assessments"
          }
          onClose={close}
        />
      )}
    </div>
  );
}
