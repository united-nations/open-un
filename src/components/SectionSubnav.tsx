"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  SecondaryHeader,
  type SecondaryHeaderLinkProps,
} from "@un-eosg/ui/components/secondary-header";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { SectionNavItem } from "@/lib/navigation";

function normalizePath(pathname: string) {
  return pathname.replace(/\/$/, "") || "/";
}

function isActive(pathname: string, item: SectionNavItem) {
  if (pathname === item.href) return true;
  return item.aliases?.some((alias) => pathname === alias) ?? false;
}

/** The tab classes of SecondaryHeader, used to measure each label. */
const TAB_CLASS = "shrink-0 px-3 py-3 text-sm font-semibold whitespace-nowrap";
const MORE_CLASS =
  "-ms-3 flex shrink-0 items-center gap-1 border-b-2 border-transparent px-3 py-3 text-sm whitespace-nowrap text-gray-600 hover:border-border hover:text-foreground data-[state=open]:text-foreground";
/** The active page as the trigger of one menu, when no tab fits beside it. */
const COLLAPSED_CLASS =
  "-ms-3 flex min-w-0 items-center gap-1 border-b-2 border-un-blue py-3 text-sm font-semibold whitespace-nowrap text-un-blue-text";
/** The gap between the tab list and the "More" menu. */
const ROW_GAP = 12;
// The "More" trigger sits ROW_GAP after the list; -ms-3 removes that gap, so
// it is spaced like a tab.

/**
 * The tabs that fit in `available` pixels. When not all fit, the active tab
 * stays and the earlier tabs come first; the rest go into the "More" menu.
 */
function fittingTabs(
  widths: readonly number[],
  active: number,
  available: number,
  moreWidth: number,
): Set<number> | "collapsed" {
  const all = new Set(widths.map((_, index) => index));
  if (widths.reduce((sum, width) => sum + width, 0) <= available) return all;
  let left = available - moreWidth - ROW_GAP;
  // Not even the active tab fits beside "More": one menu replaces the tabs.
  if (active >= 0 && widths[active] > left) return "collapsed";
  const shown = new Set<number>();
  if (active >= 0) {
    shown.add(active);
    left -= widths[active];
  }
  for (const [index, width] of widths.entries()) {
    if (index === active) continue;
    if (width > left) break;
    shown.add(index);
    left -= width;
  }
  return shown;
}

function sameTabs(
  previous: ReadonlySet<number> | "collapsed" | null,
  next: ReadonlySet<number> | "collapsed",
) {
  if (previous === null || previous === "collapsed" || next === "collapsed")
    return previous === next;
  return (
    previous.size === next.size &&
    [...next].every((index) => previous.has(index))
  );
}

export function SectionSubnav({
  items,
  label,
  nested = false,
}: {
  items: readonly SectionNavItem[];
  label: string;
  nested?: boolean;
}) {
  const pathname = normalizePath(usePathname());
  const activeItem = items.find((item) => isActive(pathname, item));
  const activeIndex = activeItem ? items.indexOf(activeItem) : -1;
  const wrapper = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState<ReadonlySet<number> | "collapsed" | null>(
    null,
  );

  // Tabs that do not fit go into a "More" menu, so the row never scrolls
  // (e.g. when the side panel narrows the page).
  useLayoutEffect(() => {
    const row = wrapper.current?.querySelector("nav")?.parentElement;
    const labels = measure.current;
    if (!row || !labels) return;
    const update = () => {
      const style = getComputedStyle(row);
      const available =
        row.clientWidth -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight) -
        2;
      const widths = Array.from(
        labels.children,
        (child) => child.getBoundingClientRect().width,
      );
      const moreWidth = widths.pop() ?? 0;
      const next = fittingTabs(widths, activeIndex, available, moreWidth);
      setShown((previous) => (sameTabs(previous, next) ? previous : next));
    };
    update();
    let mounted = true;
    void document.fonts.ready.then(() => {
      if (mounted) update();
    });
    const observer = new ResizeObserver(update);
    observer.observe(row);
    return () => {
      mounted = false;
      observer.disconnect();
    };
  }, [items, activeIndex]);

  const collapsed = shown === "collapsed";
  const isShown = (index: number) =>
    shown === null || (shown !== "collapsed" && shown.has(index));
  const visible = items.filter((_, index) => isShown(index));
  const hidden = items.filter((_, index) => !isShown(index));
  useEffect(() => {
    const nav = wrapper.current?.querySelector("nav");
    const strip =
      wrapper.current?.querySelector<HTMLElement>(".section-subnav");
    if (!nav || !strip) return;

    const updateEdges = () => {
      nav.toggleAttribute("data-more-before", nav.scrollLeft > 1);
      nav.toggleAttribute(
        "data-more-after",
        nav.scrollWidth - nav.clientWidth - nav.scrollLeft > 1,
      );
    };
    const update = () => {
      if (!nested) {
        document.documentElement.style.setProperty(
          "--section-nav-height",
          `${strip.getBoundingClientRect().height}px`,
        );
      }
      const active = nav.querySelector('[aria-current="page"]');
      if (active && nav.scrollWidth > nav.clientWidth) {
        const link = active.getBoundingClientRect();
        const box = nav.getBoundingClientRect();
        const inset = 18;
        if (link.left < box.left + inset) {
          nav.scrollLeft += link.left - box.left - inset;
        } else if (link.right > box.right - inset) {
          nav.scrollLeft += link.right - box.right + inset;
        }
      }
      updateEdges();
    };
    update();
    let mounted = true;
    void document.fonts.ready.then(() => {
      if (mounted) update();
    });
    const observer = new ResizeObserver(update);
    observer.observe(strip);
    nav.addEventListener("scroll", updateEdges, { passive: true });
    return () => {
      mounted = false;
      observer.disconnect();
      nav.removeEventListener("scroll", updateEdges);
      if (!nested)
        document.documentElement.style.removeProperty("--section-nav-height");
    };
  }, [activeItem?.href, nested]);

  // Tab links do not carry the year: each page opens on its latest year.
  const renderLink = ({ href, ...props }: SecondaryHeaderLinkProps) => (
    <Link href={href} {...props} />
  );

  const more = hidden.length > 0 && (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        className={collapsed ? COLLAPSED_CLASS : MORE_CLASS}
        aria-label={collapsed ? `${label}: ${activeItem?.label}` : undefined}
      >
        <span className={collapsed ? "min-w-0 truncate" : undefined}>
          {collapsed ? (activeItem?.label ?? "Pages") : "More"}
        </span>
        <ChevronDown aria-hidden className="size-4 shrink-0" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {(collapsed ? items : hidden).map((item) => (
          <DropdownMenuItem key={item.href} asChild>
            <Link
              href={item.href}
              aria-current={item === activeItem ? "page" : undefined}
              className={
                item === activeItem
                  ? "font-semibold text-un-blue-text"
                  : undefined
              }
            >
              {item.label}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div ref={wrapper} className="contents">
      <div
        ref={measure}
        aria-hidden
        className="pointer-events-none invisible fixed top-0 left-0 flex"
      >
        {items.map((item) => (
          <span key={item.href} className={TAB_CLASS}>
            {item.label}
          </span>
        ))}
        <span className={MORE_CLASS}>
          More
          <ChevronDown className="size-4" />
        </span>
      </div>
      <SecondaryHeader
        items={visible}
        label={label}
        activeHref={activeItem?.href}
        renderLink={renderLink}
        trailing={
          more ? (
            <div className="flex w-full items-center gap-3">{more}</div>
          ) : undefined
        }
        className={
          nested
            ? "section-subnav section-subnav-nested top-[calc(var(--site-header-height,65px)+var(--section-nav-height,47px))] min-[1408px]:top-[calc(var(--site-header-height,65px)+var(--section-nav-height,47px))]"
            : "section-subnav top-[var(--site-header-height,65px)] min-[1408px]:top-[var(--site-header-height,65px)]"
        }
      />
    </div>
  );
}
