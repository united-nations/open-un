"use client";

import { Check, ChevronDown } from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Reveal } from "@/components/Reveal";
import { cn } from "@/lib/utils";

export interface ColorKeyItem {
  key: string;
  label: string;
  /** One or two sentences that explain the term. */
  explanation?: string;
  /** The fill of this item in the chart while the key is active. */
  color: string;
  selected: boolean;
  disabled?: boolean;
  onToggle?: () => void;
}

/**
 * A chart can give its keys a place below its control row. A key inside the
 * chart's controls then opens there, unless it names its own `panelTarget`.
 */
export const ColorKeyPanelContext = createContext<HTMLElement | null>(null);

/** `max-w-3xl` of the panel, in pixels. */
const PANEL_MAX_WIDTH = 768;
/** Closest distance from the arrow to the panel's corners. */
const ARROW_MARGIN = 16;

/** A strip of fills (all items on the closed button, one fill per item). */
function Swatch({
  colors,
  className,
}: {
  colors: readonly string[];
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex h-3 w-14 shrink-0 overflow-hidden rounded-sm ring-1 ring-black/10",
        className,
      )}
    >
      {colors.map((color, index) => (
        <span
          key={`${color}-${index}`}
          className="h-full flex-1"
          style={{ backgroundColor: color }}
        />
      ))}
    </span>
  );
}

/**
 * The key of a breakdown that the chart shows only on request (funding
 * sources, financing instruments). By default the chart keeps the hues of
 * its groups. While the key is open (or previewed with the pointer), the caller
 * colors every tile by the breakdown instead (`onActiveChange`), so that one
 * color means one item everywhere. Open, each item has its color, its
 * explanation, and a toggle that shows or hides it in the chart. At least
 * one item stays shown: the caller decides that in
 * `onToggle`.
 */
export function ColorKeyDisclosure({
  title,
  label,
  items,
  note,
  className,
  panelTarget,
  onActiveChange,
}: {
  /** Name of the breakdown, such as "Funding sources". */
  title: string;
  /**
   * Button text, such as "Color by funding source". It stays the same while
   * the key is open: the open button shows the current coloring, and the
   * note under the items says how to go back.
   */
  label: string;
  items: readonly ColorKeyItem[];
  /** One line under the items. */
  note?: ReactNode;
  className?: string;
  /**
   * Where the open panel goes: an element below the control row. The panel
   * then opens below the whole row, with an arrow that points up to the
   * button, and the button keeps its place in the row. Without a target the
   * panel opens directly below the button.
   */
  panelTarget?: HTMLElement | null;
  /**
   * True while the key is open, or while the pointer rests on the closed
   * button (a preview after a short delay, so that a pointer that only
   * crosses the button does not recolor the chart).
   */
  onActiveChange?: (active: boolean) => void;
}) {
  const contextTarget = useContext(ColorKeyPanelContext);
  const target = panelTarget ?? contextTarget;
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState(false);
  const previewTimer = useRef<number | undefined>(undefined);
  const active = open || preview;
  useEffect(() => {
    onActiveChange?.(active);
  }, [active, onActiveChange]);
  useEffect(() => () => window.clearTimeout(previewTimer.current), []);
  // A key that leaves the page (for example when its measure is switched
  // off) no longer colors the chart.
  const onActiveChangeRef = useRef(onActiveChange);
  useEffect(() => {
    onActiveChangeRef.current = onActiveChange;
  }, [onActiveChange]);
  useEffect(() => () => onActiveChangeRef.current?.(false), []);
  const startPreview = () => {
    window.clearTimeout(previewTimer.current);
    previewTimer.current = window.setTimeout(() => setPreview(true), 300);
  };
  const endPreview = () => {
    window.clearTimeout(previewTimer.current);
    setPreview(false);
  };
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [arrow, setArrow] = useState<number | null>(null);
  // The panel stays left-aligned with the control row; the arrow points to
  // the middle of the button and follows it when the row wraps or resizes.
  useLayoutEffect(() => {
    if (!open || !target) return;
    const measure = () => {
      const button = buttonRef.current?.getBoundingClientRect();
      const box = target.getBoundingClientRect();
      if (!button) return;
      const middle = button.left - box.left + button.width / 2;
      const width = Math.min(box.width, PANEL_MAX_WIDTH);
      setArrow(Math.min(Math.max(middle, ARROW_MARGIN), width - ARROW_MARGIN));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(target);
    if (buttonRef.current) observer.observe(buttonRef.current);
    return () => observer.disconnect();
  }, [open, target]);
  const shown = items.filter((item) => item.selected && !item.disabled);
  const panel = (
    <Reveal open={open}>
      <div
        id={panelId}
        className={cn(
          "relative mt-2 max-w-3xl rounded-md border border-border bg-white p-3",
          target && "mb-1",
        )}
      >
        {target && open && arrow !== null && (
          <span
            aria-hidden="true"
            className="absolute -top-[7px] size-3 -translate-x-1/2 rotate-45 border-t border-l border-border bg-white"
            style={{ left: arrow }}
          />
        )}
        <ul className="space-y-1" role="group" aria-label={title}>
          {items.map((item) => (
            <li key={item.key}>
              <button
                type="button"
                aria-pressed={item.selected}
                disabled={item.disabled || !item.onToggle}
                onClick={item.onToggle}
                className="group/item flex w-full items-start gap-3 rounded-md px-2 py-2 text-left hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-un-blue disabled:cursor-not-allowed disabled:hover:bg-transparent"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-sm border",
                    item.selected && !item.disabled
                      ? "border-un-blue-dark bg-un-blue-dark text-white"
                      : "border-gray-400 bg-white",
                  )}
                >
                  {item.selected && !item.disabled && (
                    <Check className="size-3" strokeWidth={3} />
                  )}
                </span>
                <span
                  className={cn(
                    "min-w-0 flex-1",
                    (!item.selected || item.disabled) && "opacity-60",
                  )}
                >
                  <span className="flex items-center gap-2">
                    <Swatch colors={[item.color]} className="w-6" />
                    <span className="text-sm font-medium text-gray-900">
                      {item.label}
                    </span>
                  </span>
                  {item.explanation && (
                    <span className="mt-0.5 block text-sm leading-snug text-gray-600">
                      {item.explanation}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {note && (
          <p className="mt-2 border-t border-gray-100 px-2 pt-2 text-xs text-gray-600">
            {note}
          </p>
        )}
      </div>
    </Reveal>
  );
  const allShown = shown.length === items.filter((i) => !i.disabled).length;
  return (
    <div
      // Without a panel target, the open key takes the full row so that its
      // panel has room. With a target, the button keeps its place.
      className={cn(open && !target ? "w-full" : "w-full sm:w-auto", className)}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          endPreview();
          setOpen((value) => !value);
        }}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") startPreview();
        }}
        onPointerLeave={endPreview}
        className="group flex min-h-[34px] w-full flex-wrap items-center gap-x-2.5 gap-y-1 rounded-md border border-border bg-white px-3 py-1 text-left text-sm text-gray-900 transition-colors hover:border-gray-400 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-un-blue aria-expanded:border-gray-400 aria-expanded:bg-gray-50 sm:inline-flex sm:w-auto"
      >
        <Swatch
          colors={items
            .filter((item) => item.selected && !item.disabled)
            .map((item) => item.color)}
          className="w-16"
        />
        <span className="font-medium">{label}</span>
        <span className="ms-auto flex items-center gap-1 text-gray-600 sm:ms-0">
          {/* On narrow screens "All shown" does not fit on the button's line. */}
          <span className={cn(allShown && "max-sm:sr-only")}>
            {allShown
              ? "All shown"
              : `${shown.length} of ${items.length} shown`}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "size-4 shrink-0 text-gray-500 transition-transform",
              open && "rotate-180",
            )}
          />
        </span>
      </button>
      {target ? createPortal(panel, target) : panel}
    </div>
  );
}
