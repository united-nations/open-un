"use client";

import { SiteHeader as UiSiteHeader } from "@un-eosg/ui/components/site-header";
import dynamic from "next/dynamic";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { usePanelSpaceOnRoute } from "@/hooks/useDeepLink";

import { HeaderSearchButton } from "@/components/search/SearchTriggers";
import { FEATURES } from "@/lib/featureFlags";
import { LINK_DESCRIPTIONS } from "@/components/SectionLinkCards";
import {
  subpages,
  visibleAboutNav,
  visibleSecretariatNav,
  visibleSystemNav,
  type SectionNavItem,
} from "@/lib/navigation";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

// Own chunk: the landing teaser never loads search.
const OmniSearch = dynamic(
  () => import("@/components/search/OmniSearch").then((m) => m.OmniSearch),
  { ssr: false },
);

// Each section opens a panel of its pages: there is no page for a section
// as such, so the reader picks one of its pages.
const navItems: {
  href: string;
  label: string;
  description?: string;
  pages: () => SectionNavItem[];
}[] = [
  {
    href: "/system",
    label: "UN System Financials",
    description:
      "All UN organizations that report their finances to the UN System Chief Executives Board",
    pages: visibleSystemNav,
  },
  {
    href: "/secretariat",
    label: "UN Secretariat Financials",
    description:
      "The UN Secretariat: departments and offices, peacekeeping operations and special political missions",
    pages: visibleSecretariatNav,
  },
  { href: "/about", label: "About", pages: visibleAboutNav },
];

function withBase(path: string) {
  if (!basePath) return path;
  return path === "/" ? `${basePath}/` : `${basePath}${path}`;
}

export function SiteHeader() {
  const wrapper = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const header = wrapper.current?.querySelector("header");
    if (!header) return;
    const update = () =>
      document.documentElement.style.setProperty(
        "--site-header-height",
        `${header.getBoundingClientRect().height}px`,
      );
    update();
    const observer = new ResizeObserver(update);
    observer.observe(header);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--site-header-height");
    };
  }, []);
  // On wide screens the shared header draws the emblem in the page margin as
  // a second link home, before the lockup link. Keep it for the mouse, but
  // give keyboard and screen-reader users one home link only.
  useEffect(() => {
    const links = wrapper.current?.querySelectorAll<HTMLAnchorElement>(
      "header > :first-child > a",
    );
    if (!links || links.length < 2) return;
    const emblem = links[0];
    emblem.tabIndex = -1;
    emblem.setAttribute("aria-hidden", "true");
  }, []);
  // The shared header has no prop to name its navigation landmark.
  useEffect(() => {
    wrapper.current
      ?.querySelector("header nav")
      ?.setAttribute("aria-label", "Main");
  }, []);
  // The main navigation shows in full only when all of it fits beside the
  // side panel. Otherwise the header uses its mobile menu (globals.css).
  const [collapsed, setCollapsed] = useState(false);
  const needed = useRef(0);
  useLayoutEffect(() => {
    const header = wrapper.current?.querySelector("header");
    const row = header?.firstElementChild;
    const nav = header?.querySelector("nav");
    const end = nav?.parentElement;
    // The last link of the row is the home lockup; the first may be the
    // emblem in the page margin.
    const home = row
      ? Array.from(row.querySelectorAll(":scope > a")).at(-1)
      : undefined;
    if (!row || !nav || !end || !home) return;
    const update = () => {
      const style = getComputedStyle(row);
      const width =
        row.clientWidth -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight);
      // The full width is known only while the full navigation shows.
      if (nav.offsetWidth > 0) {
        needed.current =
          home.getBoundingClientRect().width +
          parseFloat(style.columnGap) +
          end.scrollWidth;
      }
      setCollapsed(needed.current > 0 && width < needed.current);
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
  }, []);
  const pathname = usePathname();
  usePanelSpaceOnRoute(pathname);
  // Section links do not carry the year: each page opens on its latest year.
  const sectionHref = (href: string) => withBase(href);
  const activePath = pathname.replace(/\/$/, "") || "/";
  const activeItem = navItems.find(
    (item) =>
      activePath === item.href || activePath.startsWith(`${item.href}/`),
  );

  return (
    <div
      ref={wrapper}
      className="contents"
      data-site-header
      data-nav-collapsed={collapsed || undefined}
    >
      <UiSiteHeader
        // One name, "Open UN" (owner decision; ported from 720e146). The
        // shared header hides the brand half on phones and keeps the
        // descriptor, so the name is the descriptor and the brand stays empty.
        brand=""
        descriptor="Open UN"
        href={withBase("/")}
        homeLabel="Open UN home"
        navItems={(FEATURES.portal ? navItems : []).map((item) => ({
          href: sectionHref(item.href),
          label: item.label,
          description: item.description,
          pages: item.pages().map((page) => ({
            href: sectionHref(page.href),
            label: page.label,
            description: LINK_DESCRIPTIONS[page.href]?.replace(/\.$/, ""),
            pages: subpages(page.href).map((sub) => ({
              href: sectionHref(sub.href),
              label: sub.label,
            })),
          })),
        }))}
        activeHref={activeItem ? sectionHref(activeItem.href) : undefined}
        currentHref={sectionHref(activePath)}
        mobileMenuLabel="Open navigation menu"
        emblemPlacement="outboard"
        transparency="low"
        containerClassName="max-w-6xl px-6 md:px-12 lg:px-16"
      >
        {FEATURES.portal && (
          <>
            <HeaderSearchButton />
            <OmniSearch />
          </>
        )}
      </UiSiteHeader>
    </div>
  );
}
