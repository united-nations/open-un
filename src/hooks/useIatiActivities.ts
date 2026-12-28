"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { replaceUrlKeepingPanel } from "@/hooks/useDeepLink";
import { useYearResource } from "@/hooks/useYearResource";
import { loadStaticData, loadYearData } from "@/lib/data";
import {
  activityFilters,
  shardOf,
  withActivityFilters,
  type ActivitiesYear,
  type ActivityDetail,
  type ActivityFilters,
} from "@/lib/iatiActivities";
import { useYearRanges } from "@/lib/useYearRanges";

const years = new Map<number, Promise<ActivitiesYear>>();
const shards = new Map<number, Promise<Record<string, ActivityDetail>>>();

/** One request per key; a failed request is forgotten, so it can be repeated. */
function cached<T>(
  cache: Map<number, Promise<T>>,
  key: number,
  load: () => Promise<T>,
): Promise<T> {
  let request = cache.get(key);
  if (!request) {
    request = load().catch((error: unknown) => {
      cache.delete(key);
      throw error;
    });
    cache.set(key, request);
  }
  return request;
}

export function useActivitiesYear(year: number) {
  const available =
    useYearRanges().iatiActivities?.years.includes(year) ?? false;
  const load = useCallback(
    () =>
      cached(years, year, () =>
        loadYearData<ActivitiesYear>("iati-activities", year),
      ),
    [year],
  );
  return {
    ...useYearResource<ActivitiesYear | null>(
      String(year),
      null,
      !available,
      load,
      null,
    ),
    available,
  };
}

/** The details of one activity; `value` is null when the id is not known. */
export function useActivityDetail(id: string) {
  const load = useCallback(async () => {
    const shard = shardOf(id);
    const details = await cached(shards, shard, () =>
      loadStaticData<Record<string, ActivityDetail>>(
        `iati-activities/${shard}.json`,
      ),
    );
    return details[id] ?? null;
  }, [id]);
  return useYearResource<ActivityDetail | null>(id, null, false, load, null);
}

const CHANGE_EVENT = "activityfilterschange";

function subscribe(callback: () => void) {
  window.addEventListener("popstate", callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("popstate", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

/** Follows links of the router to this page, which fire no window event. */
export function useRouterFilterChanges() {
  const params = useSearchParams();
  useEffect(() => {
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, [params]);
}

/**
 * The page filters in the URL query, so that a filtered list can be shared.
 * A choice is a new history entry (Back undoes it); typing replaces it.
 */
export function useActivityFilters(): [
  ActivityFilters,
  (
    change: Partial<ActivityFilters>,
    options?: { history?: "push" | "replace"; closePanel?: boolean },
  ) => void,
] {
  const search = useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => "",
  );
  const filters = useMemo(() => activityFilters(search), [search]);
  const setFilters = useCallback(
    (
      change: Partial<ActivityFilters>,
      {
        history = "push",
        closePanel = false,
      }: { history?: "push" | "replace"; closePanel?: boolean } = {},
    ) => {
      const { pathname, search, hash } = window.location;
      const next = withActivityFilters(search, {
        ...activityFilters(search),
        ...change,
      });
      if (next === search && !closePanel) return;
      const url = `${pathname}${next}${closePanel ? "" : hash}`;
      // Without a state of its own: the router ignores an entry that carries
      // its state, and would later restore the old address.
      if (history === "push") window.history.pushState(null, "", url);
      else replaceUrlKeepingPanel(url);
      window.dispatchEvent(new Event(CHANGE_EVENT));
      // The panel follows the hash.
      if (closePanel && hash)
        window.dispatchEvent(new HashChangeEvent("hashchange"));
    },
    [],
  );
  return [filters, setFilters];
}
