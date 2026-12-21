"use client";

import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type RefObject,
} from "react";
import { DetailDrawer as BaseDetailDrawer } from "@un-eosg/ui/components/detail-drawer";
import { markPanelUserAction } from "@/hooks/useDeepLink";
import { PANEL_FOCUS } from "@/lib/featureFlags";
import { panelFocusPath } from "@/lib/panelHistory";

export { DrawerTitle } from "@un-eosg/ui/components/detail-drawer";

/** Where the drawer is a non-modal side panel (the @un-eosg/ui default). */
const SIDE_QUERY = "(min-width: 1024px)";
const PANEL_SELECTOR = "[data-detail-drawer]";
/** Keep in step with the transition in panel-focus.css. */
const FADE_MS = 200;

/** Clicks, keys and swipes inside a panel are user actions (see clearSidebarHash). */
function markIfInPanel(event: Event) {
  if (event.target instanceof Element && event.target.closest(PANEL_SELECTOR))
    markPanelUserAction();
}

function insidePanel(target: EventTarget | null) {
  return target instanceof Element && target.closest(PANEL_SELECTOR) !== null;
}

/** A press on something that acts by itself (a link, a tile, a control). */
const CLICKABLE =
  "a, button, input, select, textarea, label, summary, [role='button'], [role='link'], [role='tab'], [role='option'], [tabindex]:not([tabindex='-1'])";
function onClickable(target: EventTarget | null) {
  return target instanceof Element && target.closest(CLICKABLE) !== null;
}

function isWide() {
  return typeof window !== "undefined" && window.matchMedia(SIDE_QUERY).matches;
}

/** Counts focus starts, so a fade-out does not undo a newer focus. */
let focusGeneration = 0;

function clearFocusMarks() {
  for (const node of document.querySelectorAll(
    "[data-panel-focus-path], [data-panel-focus-source]",
  )) {
    node.removeAttribute("data-panel-focus-path");
    node.removeAttribute("data-panel-focus-source");
  }
  delete document.documentElement.dataset.panelFocus;
}

/**
 * The chart that `data-panel-owner` names (an element id), for panels that
 * one component renders for several charts (CebAssessmentSidebars).
 */
function namedOwnerPath(anchor: Element, main: Element) {
  const id = anchor
    .closest("[data-panel-owner]")
    ?.getAttribute("data-panel-owner");
  if (!id) return null;
  const owner = document.getElementById(id);
  if (!owner || !main.contains(owner))
    throw new Error(`Panel owner #${id} is not on this page.`);
  const path: Element[] = [];
  for (let node = owner; node !== main; node = node.parentElement!)
    path.push(node.parentElement!);
  return { owner, path };
}

/**
 * Panel focus (feature flag `panelFocus`): while a side panel is open on a
 * wide screen, the chart that owns it keeps full emphasis and the rest of the
 * site (other page content, header and footer) is dimmed (panel-focus.css).
 * The dim stays while the panel is open: another tile switches the panel, a
 * click outside closes it (useCloseOnOutsidePress). Panels outside a page
 * body (such as those of PanelHosts) do not dim the page.
 */
function usePanelFocus(anchor: RefObject<HTMLSpanElement | null>) {
  const [focusing] = useState(() => PANEL_FOCUS && isWide());
  useEffect(() => {
    if (!focusing) return;
    const main = document.getElementById("main-content");
    const found =
      anchor.current && main
        ? (namedOwnerPath(anchor.current, main) ??
          panelFocusPath<Element>(anchor.current, main))
        : null;
    if (!found) return;

    const generation = ++focusGeneration;
    clearFocusMarks();
    // Up to <body>: the header and footer, siblings of main, dim as well.
    for (const node of [...found.path, document.body])
      node.setAttribute("data-panel-focus-path", "");
    found.owner.setAttribute("data-panel-focus-source", "");
    document.documentElement.dataset.panelFocus = "on";
    return () => {
      if (generation !== focusGeneration) return;
      // Fade back in, then remove the marks (unless a newer focus started).
      document.documentElement.dataset.panelFocus = "off";
      setTimeout(() => {
        if (generation === focusGeneration) clearFocusMarks();
      }, FADE_MS);
    };
  }, [anchor, focusing]);
  return focusing;
}

/**
 * On wide screens, a click outside the panel on nothing clickable closes the
 * panel. Clickable things (other tiles, links, controls) keep their own
 * action.
 */
function useCloseOnOutsidePress(close: () => void) {
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  }, [close]);
  useEffect(() => {
    let start: { x: number; y: number } | null = null;
    const onPointerDown = (event: PointerEvent) => {
      start = { x: event.clientX, y: event.clientY };
    };
    // A click, not a press: a drag, a pan or a text selection is not a close.
    const onClick = (event: MouseEvent) => {
      const from = start;
      start = null;
      if (!isWide() || event.button !== 0 || !from) return;
      if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > 4)
        return;
      if (window.getSelection()?.toString()) return;
      if (!keepsPanel(event.target)) closeRef.current();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("click", onClick);
    };
  }, []);
}

/**
 * Targets that keep the panel open on a click: the panel, anything that acts
 * by itself, layers opened from the panel (popovers, lists, tooltips), chart
 * marks (SVG, such as map bubbles) and the page's own scroll bar.
 */
function keepsPanel(target: EventTarget | null) {
  if (!(target instanceof Element)) return true;
  if (target === document.documentElement) return true;
  return (
    insidePanel(target) ||
    onClickable(target) ||
    target.closest(
      "[data-radix-popper-content-wrapper], [role='dialog'], [role='listbox'], [role='tooltip'], [role='menu'], svg, canvas",
    ) !== null
  );
}

/**
 * Open's detail panel: a non-modal side panel that pushes the page on wide
 * screens (see `html[data-detail-panel]` in globals.css), a modal drawer below.
 * A close the user makes (button, Escape, swipe) goes Back in history when the
 * panel's entry was pushed by this page.
 */
export function DetailDrawer({
  onClose,
  ...props
}: ComponentProps<typeof BaseDetailDrawer>) {
  useEffect(() => {
    const events = ["click", "keydown", "touchend"] as const;
    for (const type of events)
      document.addEventListener(type, markIfInPanel, true);
    return () => {
      for (const type of events)
        document.removeEventListener(type, markIfInPanel, true);
    };
  }, []);
  const anchor = useRef<HTMLSpanElement | null>(null);
  const focusing = usePanelFocus(anchor);
  const close = () => {
    markPanelUserAction();
    onClose();
  };
  useCloseOnOutsidePress(close);
  return (
    <>
      {/* The drawer is portalled to <body>; this marks where its owner is. */}
      {focusing && <span ref={anchor} hidden data-panel-focus-anchor="" />}
      <BaseDetailDrawer
        layout="responsive"
        {...props}
        // Escape is handled outside the panel's own events.
        onClose={close}
      />
    </>
  );
}
