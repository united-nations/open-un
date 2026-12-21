"use client";
import { useCallback, useSyncExternalStore } from "react";
import { viewInSearch, withView, type ViewChoice } from "@/lib/viewParams";

const CHANGE_EVENT = "viewparamchange";

function subscribe(callback: () => void) {
  window.addEventListener("popstate", callback);
  window.addEventListener("hashchange", callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("popstate", callback);
    window.removeEventListener("hashchange", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

/**
 * A chart view kept in the URL query (see viewParams). The static HTML and
 * the hydration render use the fallback; the URL is read after that. A change
 * replaces the history entry, so Back still leaves the page or closes the
 * panel. All components that use the same choice stay in step.
 */
export function useViewParam<T extends string>(
  choice: ViewChoice<T>,
): [T, (view: T) => void] {
  const view = useSyncExternalStore(
    subscribe,
    () => viewInSearch(choice, window.location.search),
    () => choice.fallback,
  );
  const setView = useCallback(
    (next: T) => {
      const href = withView(choice, window.location.href, next);
      const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (href === current) return;
      window.history.replaceState(window.history.state, "", href);
      window.dispatchEvent(new Event(CHANGE_EVENT));
    },
    [choice],
  );
  return [view, setView];
}
