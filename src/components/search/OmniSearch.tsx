"use client";

import {
  BookOpen,
  Building2,
  ChevronRight,
  CircleHelp,
  Coins,
  FileText,
  Flag,
  Globe2,
  LayoutGrid,
  HandCoins,
  Landmark,
  Layers,
  PiggyBank,
  Shield,
  Target,
  type LucideIcon,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { navigateToSidebar } from "@/hooks/useDeepLink";
import { decodePanelValue, markPanelLanding } from "@/lib/panelHistory";
import { withQueryParam } from "@/lib/urlParams";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  deepLinkHref,
  targetLabel,
  targetRoute,
  type LinkTarget,
} from "@/lib/deepLinks";
import {
  DEFAULT_STAGE,
  STAGE_PARAM,
  stageInSearch,
  useGlobalYear,
  yearOfPage,
} from "@/lib/globalYear";
import { defaultPageYear, pageYears, stageForYear } from "@/lib/pageYears";
import { YEAR_PARAM } from "@/lib/yearParam";
import { isDrawerEnabled, isNoteEnabled } from "@/lib/featureFlags";
import { isRouteEnabled } from "@/lib/navigation";
import {
  enabledRecords,
  prepare,
  search,
  targetYears,
  toLinkTarget,
  type PreparedRecord,
  type SearchIndex,
  type SearchRecord,
  type SearchType,
} from "@/lib/search";
import { OPEN_SEARCH_EVENT, takeOpenRequest } from "./events";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const PER_GROUP = 5;
const EXAMPLES = ["Brazil", "WFP", "DPPA", "Section 3", "UNIFIL", "SDG 4"];

const ICONS: Record<SearchType, LucideIcon> = {
  memberState: Flag,
  organization: Building2,
  secretariatEntity: Landmark,
  budget: BookOpen,
  peacekeepingMission: Shield,
  trustFund: PiggyBank,
  pooledFund: Coins,
  goal: Target,
  function: Layers,
  contributor: HandCoins,
  country: Globe2,
  group: LayoutGrid,
  page: FileText,
  question: CircleHelp,
};

interface HitTarget {
  target: LinkTarget;
  label: string;
  /** True if the target is on the page the reader is on. */
  onPage: boolean;
  /**
   * The year in which the target would open: the reader's year on this page,
   * the latest year of another page (links do not carry the year).
   */
  year: number;
  /** Undefined: the target has data for `year` (or is a page). */
  otherYear?: number;
}

interface Hit {
  record: SearchRecord;
  targets: HitTarget[];
  /**
   * True if Enter shows the data views instead of opening the first: a
   * country with both contributions and expenditure in the country. The two
   * are different questions, so neither is a silent default, on any page.
   */
  choose: boolean;
}

/** Drawers of a country: money from it, and money used in it. */
const CONTRIBUTOR_DRAWER = "donor";
const LOCATION_DRAWER = "country";

const GATES = {
  route: isRouteEnabled,
  drawer: isDrawerEnabled,
  note: isNoteEnabled,
};

/** The index with the targets this build profile enables. */
function usableIndex(index: SearchIndex): PreparedRecord[] {
  return prepare(enabledRecords(index.records, GATES));
}

/**
 * The data views of a record for the reader's year and page. A view on this
 * page opens in the reader's year; a view on another page opens in that
 * page's latest year. Targets with the same label (a name spelled
 * differently in other years, a budget line with a new id) are one view:
 * the target with data for that year, else the latest one. Views on the
 * current page come first.
 */
function hitOf(record: SearchRecord, readerYear: number, route: string): Hit {
  const views = new Map<string, HitTarget & { latest: number }>();
  for (const target of record.targets) {
    const link = toLinkTarget(target);
    const label =
      target[0] === "page"
        ? target[2]
        : (target[3] ?? targetLabel(toLinkTarget(target)));
    const key = `${target[0]}\u0000${label}`;
    const years = targetYears(target);
    const latest = years ? Math.max(...years) : Infinity;
    const onPage = targetRoute(link) === route;
    const year = onPage
      ? readerYear
      : defaultPageYear(pageYears(targetRoute(link)), DEFAULT_STAGE);
    const hasYear = !years || years.includes(year);
    const view = {
      target: link,
      label,
      onPage,
      year,
      otherYear: hasYear ? undefined : latest,
      latest,
    };
    const current = views.get(key);
    if (
      !current ||
      (current.otherYear !== undefined && (hasYear || latest > current.latest))
    )
      views.set(key, view);
  }
  const targets: HitTarget[] = [...views.values()].map((view) => ({
    target: view.target,
    label: view.label,
    onPage: view.onPage,
    year: view.year,
    otherYear: view.otherYear,
  }));
  // Stable: the index order stays within each group.
  targets.sort((a, b) => Number(b.onPage) - Number(a.onPage));
  const drawerOf = (item: HitTarget) =>
    "drawer" in item.target ? item.target.drawer : undefined;
  const isMain = (item: HitTarget) =>
    drawerOf(item) === CONTRIBUTOR_DRAWER || drawerOf(item) === LOCATION_DRAWER;
  const choose =
    targets.some((item) => drawerOf(item) === CONTRIBUTOR_DRAWER) &&
    targets.some((item) => drawerOf(item) === LOCATION_DRAWER);
  if (choose) {
    // The two main views of a country first: contributions, then
    // expenditure in the country; the other views keep their order.
    const main = targets
      .filter(isMain)
      .sort(
        (a, b) =>
          Number(drawerOf(b) === CONTRIBUTOR_DRAWER) -
          Number(drawerOf(a) === CONTRIBUTOR_DRAWER),
      );
    return {
      record,
      targets: [...main, ...targets.filter((item) => !isMain(item))],
      choose,
    };
  }
  return { record, targets, choose };
}

/** "No data for 2025 · opens 2023". */
function otherYearNote(year: number, otherYear: number): string {
  return `No data for ${year} · opens ${otherYear}`;
}

type IndexState =
  | { status: "idle" | "loading" }
  | { status: "ready"; prepared: PreparedRecord[] }
  | { status: "error"; message: string };

/**
 * The omni search dialog (round-1 plan S6). One instance, in the site
 * header. Opens with "/", Ctrl/Cmd+K, the header button or the home field;
 * loads public/data/search-index.json on first open. Enter opens the default
 * target; Right arrow (touch: "⋯") shows the other data views.
 */
export function OmniSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [value, setValue] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [allGroups, setAllGroups] = useState<Set<SearchType>>(new Set());
  const [index, setIndex] = useState<IndexState>({ status: "idle" });
  const opener = useRef<HTMLElement | null>(null);
  /** A result was chosen: the opened page or panel keeps the focus. */
  const chose = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const year = useGlobalYear();
  const route = (usePathname() ?? "/").replace(/\/+$/, "");

  const loading = useRef(false);
  const load = useCallback(() => {
    if (loading.current) return;
    loading.current = true;
    setIndex({ status: "loading" });
    fetch(`${basePath}/data/search-index.json`)
      .then((response) => {
        if (!response.ok)
          throw new Error(`Search index: HTTP ${response.status}`);
        return response.json() as Promise<SearchIndex>;
      })
      .then((data) =>
        setIndex({ status: "ready", prepared: usableIndex(data) }),
      )
      .catch((error: unknown) => {
        // Shown in the dialog; the next open tries again.
        loading.current = false;
        console.error(error);
        setIndex({
          status: "error",
          message: error instanceof Error ? error.message : String(error),
        });
      });
  }, []);

  const show = useCallback(
    (initial = "") => {
      opener.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      chose.current = false;
      setQuery(initial);
      setExpanded(null);
      setAllGroups(new Set());
      setOpen(true);
      load();
    },
    [load],
  );

  useEffect(() => {
    const onOpen = () => {
      const request = takeOpenRequest();
      if (request) show(request.query);
    };
    // A click before this chunk loaded left its request waiting.
    const frame = requestAnimationFrame(onOpen);
    const onKey = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName ?? "");
      if (
        (event.key === "k" || event.key === "K") &&
        (event.metaKey || event.ctrlKey)
      ) {
        event.preventDefault();
        show();
      } else if (
        event.key === "/" &&
        !typing &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey
      ) {
        event.preventDefault();
        show();
      }
    };
    window.addEventListener(OPEN_SEARCH_EVENT, onOpen);
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener(OPEN_SEARCH_EVENT, onOpen);
      window.removeEventListener("keydown", onKey);
    };
  }, [show]);

  const groups = useMemo(
    () => (index.status === "ready" ? search(index.prepared, query) : []),
    [index, query],
  );
  const total = groups.reduce((sum, group) => sum + group.total, 0);

  /**
   * Opens a data view on this page in the reader's year, on another page in
   * that page's latest year; in the latest year of the view when that year
   * has no data for it. The year and stage do not carry to another page.
   */
  const go = ({
    target,
    otherYear,
  }: Pick<HitTarget, "target" | "otherYear">) => {
    const href = deepLinkHref(
      "drawer" in target && otherYear !== undefined
        ? { ...target, year: otherYear }
        : target,
    );
    chose.current = true;
    setOpen(false);
    const url = new URL(href, "http://x");
    const here = window.location.pathname.slice(basePath.length) || "/";
    const samePage = url.pathname === here;
    // A budget year opens in a stage that has it (F5).
    const page = pageYears(url.pathname);
    if (page?.stages) {
      const search = samePage ? window.location.search : "";
      const stage = stageInSearch(search);
      const targetYear = url.searchParams.get(YEAR_PARAM);
      const opened = stageForYear(
        page,
        stage,
        targetYear !== null
          ? Number(targetYear)
          : yearOfPage(url.pathname, search),
      );
      if (opened !== stage) url.searchParams.set(STAGE_PARAM, opened);
    }
    if (samePage) {
      // Same page: keep the current query keys (C8), set the target's keys.
      let search = window.location.search;
      for (const [key, value] of url.searchParams)
        search = withQueryParam(`/${search}`, key, value).slice(1);
      const panel = /^#([A-Za-z][\w-]*)=(.*)$/.exec(url.hash);
      const value = panel && decodePanelValue(panel[2]);
      if (search === window.location.search && panel && value !== null) {
        // Only the drawer changes: use the panel history policy.
        navigateToSidebar(panel[1], value);
      } else {
        window.history.pushState(null, "", `${search}${url.hash}`);
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      }
    } else {
      // Another page opens on its own latest year unless the target names one.
      const query = url.searchParams.toString();
      router.push(`${url.pathname}${query ? `?${query}` : ""}${url.hash}`);
    }
    // A panel opened from the search is a landing (see DetailDrawer). After
    // navigateToSidebar, which ends any earlier landing.
    markPanelLanding(url.hash);
  };

  const hitsById = new Map<string, Hit>();
  const visible = groups.map((group) => {
    const records = allGroups.has(group.type)
      ? group.records
      : group.records.slice(0, PER_GROUP);
    for (const record of records)
      hitsById.set(record.id, hitOf(record, year, route));
    return { ...group, records };
  });
  const selectedId = value.startsWith("hit:") ? value.slice(4) : null;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Right and Left move the caret, except at the end of the query.
    const field = event.target;
    if (
      field instanceof HTMLInputElement &&
      (field.selectionStart !== field.value.length ||
        field.selectionEnd !== field.value.length)
    )
      return;
    if (event.key === "ArrowRight" && selectedId) {
      const hit = hitsById.get(selectedId);
      if (hit && hit.targets.length > 1) {
        event.preventDefault();
        setExpanded(selectedId);
        setValue(`sub:${selectedId}:1`);
      }
    } else if (event.key === "ArrowLeft" && expanded) {
      event.preventDefault();
      setValue(`hit:${expanded}`);
      setExpanded(null);
    }
  };

  const status =
    index.status === "loading"
      ? "Loading the search index"
      : index.status === "error"
        ? "Search is not available"
        : !query.trim()
          ? ""
          : total === 0
            ? "No results"
            : `${total} ${total === 1 ? "result" : "results"}`;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        showCloseButton
        onCloseAutoFocus={(event) => {
          // After a choice, the panel (or the new page) takes the focus;
          // the opener (e.g. the header Search button) must not take it back.
          if (chose.current) event.preventDefault();
          else if (opener.current?.isConnected) {
            event.preventDefault();
            opener.current.focus();
          }
        }}
        className="top-0 left-0 flex h-dvh max-h-none w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none p-0 sm:top-[12vh] sm:left-1/2 sm:h-auto sm:max-h-[76vh] sm:max-w-2xl sm:-translate-x-1/2 sm:rounded-lg"
      >
        <DialogTitle className="sr-only">Search</DialogTitle>
        <DialogDescription className="sr-only">
          Search Member States, organizations, Secretariat entities, budget
          sections, funds and pages. Use the arrow keys to move, Enter to open,
          and the right arrow to see more data views of a result.
        </DialogDescription>
        <Command
          shouldFilter={false}
          value={value}
          onValueChange={setValue}
          onKeyDown={onKeyDown}
          loop
          className="min-h-0 flex-1 rounded-none [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-heading]]:uppercase"
        >
          <div className="pe-10 [&_[data-slot=command-input-wrapper]]:h-14">
            <CommandInput
              value={query}
              onValueChange={(next) => {
                setQuery(next);
                setExpanded(null);
                setAllGroups(new Set());
              }}
              placeholder="Search countries, organizations, budget sections…"
              aria-label="Search"
              ref={input}
              className="text-base"
            />
          </div>
          <p aria-live="polite" role="status" className="sr-only">
            {status}
          </p>
          <CommandList className="max-h-none min-h-0 flex-1 overscroll-contain pb-2 sm:max-h-[calc(76vh-3.5rem)]">
            {index.status === "error" && (
              <p role="alert" className="px-4 py-6 text-sm text-red-700">
                Search is not available: {index.message}
              </p>
            )}
            {index.status === "loading" && (
              <p className="px-4 py-6 text-sm text-muted-foreground">
                Loading…
              </p>
            )}
            {index.status === "ready" && !query.trim() && (
              <div className="px-4 py-5 text-sm text-muted-foreground">
                <p>
                  Find a Member State, an organization, an office, a budget
                  section, a fund or a question.
                </p>
                <p className="mt-3 flex flex-wrap items-center gap-2">
                  <span>Try:</span>
                  {EXAMPLES.map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => {
                        setQuery(example);
                        input.current?.focus();
                      }}
                      className="rounded-full border px-3 py-1 text-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-un-blue focus-visible:outline-none"
                    >
                      {example}
                    </button>
                  ))}
                </p>
              </div>
            )}
            {index.status === "ready" && query.trim() && (
              <CommandEmpty className="px-4 py-6 text-sm">
                No results for “{query.trim()}”. Try a country, an organization
                or a budget section, for example Brazil, WFP or Section 3.
              </CommandEmpty>
            )}
            {visible.map((group) => (
              <CommandGroup key={group.type} heading={group.title}>
                {group.records.map((record) => {
                  const hit = hitsById.get(record.id)!;
                  const Icon = ICONS[record.type];
                  const isOpen = expanded === record.id;
                  const more = hit.targets.length > 1;
                  const single = hit.targets[0];
                  return (
                    <div key={record.id} className="contents">
                      <CommandItem
                        value={`hit:${record.id}`}
                        onSelect={() => {
                          if (!hit.choose) return go(single);
                          setExpanded(record.id);
                          setValue(`sub:${record.id}:0`);
                        }}
                        className="min-h-11 gap-3 px-3 py-2"
                      >
                        <Icon aria-hidden className="size-4" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">
                            {record.label}
                            {record.code && record.code !== record.label && (
                              <span className="ms-2 text-xs text-muted-foreground">
                                {record.code}
                              </span>
                            )}
                          </span>
                          {record.context && (
                            <span className="block truncate text-xs text-muted-foreground">
                              {record.context}
                            </span>
                          )}
                          {!more && single.otherYear !== undefined && (
                            <span className="block text-xs text-muted-foreground">
                              {otherYearNote(single.year, single.otherYear)}
                            </span>
                          )}
                        </span>
                        {more && (
                          <span className="sr-only">
                            {hit.choose
                              ? `${hit.targets.length} data views. Enter: choose one.`
                              : `Opens ${single.label}. Right arrow: ${hit.targets.length} data views.`}
                          </span>
                        )}
                      </CommandItem>
                      {more && !isOpen && (
                        // Pointer and touch; keyboard users press →.
                        <div className="ms-10 me-3 mb-1.5 flex flex-wrap gap-1.5">
                          {hit.targets.map((item, position) => (
                            <button
                              key={`${record.id}:chip:${position}`}
                              type="button"
                              tabIndex={-1}
                              onClick={() => go(item)}
                              title={
                                item.otherYear === undefined
                                  ? undefined
                                  : otherYearNote(item.year, item.otherYear)
                              }
                              className={`rounded-full border px-2.5 py-0.5 text-xs hover:bg-accent ${
                                item.otherYear === undefined
                                  ? "text-foreground"
                                  : "border-dashed text-muted-foreground"
                              }`}
                            >
                              {item.label}
                              {item.otherYear !== undefined &&
                                ` · ${item.otherYear}`}
                              {item.onPage && (
                                <span className="ms-1 text-muted-foreground">
                                  · this page
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                      {isOpen &&
                        hit.targets.map((item, position) => (
                          <CommandItem
                            key={`${record.id}:${position}`}
                            value={`sub:${record.id}:${position}`}
                            onSelect={() => go(item)}
                            className="ms-7 min-h-11 gap-2 px-3 py-2 text-sm"
                          >
                            <ChevronRight aria-hidden className="size-3.5" />
                            <span className="flex-1">
                              {item.label}
                              {item.otherYear !== undefined && (
                                <span className="block text-xs text-muted-foreground">
                                  {otherYearNote(item.year, item.otherYear)}
                                </span>
                              )}
                            </span>
                            {(item.onPage ||
                              (position === 0 && !hit.choose)) && (
                              <span className="text-xs text-muted-foreground">
                                {item.onPage ? "this page" : "default"}
                              </span>
                            )}
                          </CommandItem>
                        ))}
                    </div>
                  );
                })}
                {!allGroups.has(group.type) && group.total > PER_GROUP && (
                  <CommandItem
                    value={`more:${group.type}`}
                    onSelect={() =>
                      setAllGroups((current) =>
                        new Set(current).add(group.type),
                      )
                    }
                    className="min-h-11 px-3 py-2 text-sm text-un-blue-text"
                  >
                    Show all {group.total}
                  </CommandItem>
                )}
              </CommandGroup>
            ))}
          </CommandList>
          <p className="hidden border-t px-4 py-2 text-xs text-muted-foreground sm:block">
            <kbd className="font-sans">↑↓</kbd> move ·{" "}
            <kbd className="font-sans">Enter</kbd> open ·{" "}
            <kbd className="font-sans">→</kbd> all data views ·{" "}
            <kbd className="font-sans">Esc</kbd> close
          </p>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
