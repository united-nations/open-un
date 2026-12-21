import type { ReactNode } from "react";
import { HomeChartCards } from "@/components/HomeChartCards";
import { isRouteEnabled } from "@/lib/navigation";
import { relatedDataLink } from "@/lib/relatedDataPages";

/**
 * A short text directly below a chart that says why another page matters
 * here, with the card of that page at its right. The card stacks below the
 * text on narrow screens. `search` opens the page on a view (see
 * viewParams); the text should link to the same address.
 */
export function RelatedPageNote({
  href,
  search,
  children,
}: {
  href: string;
  search?: string;
  children: ReactNode;
}) {
  if (!isRouteEnabled(href)) return null;
  return (
    <div
      className="mt-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between md:gap-6"
      data-related-page-note
    >
      <p className="max-w-3xl text-sm leading-relaxed text-gray-600 [&_a]:underline [&_a]:underline-offset-2">
        {children}
      </p>
      <div className="w-full max-w-sm shrink-0 md:w-80">
        <HomeChartCards
          links={[relatedDataLink(href, search)]}
          layout="related"
          listClassName="grid grid-cols-1"
        />
      </div>
    </div>
  );
}
