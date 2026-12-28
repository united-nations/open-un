"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FinancialPanelHeading } from "@un-eosg/ui/components/financial-panel-parts";
import { useActivityFilters } from "@/hooks/useIatiActivities";
import {
  NO_ACTIVITY_FILTERS,
  withActivityFilters,
  type ActivityFilters,
} from "@/lib/iatiActivities";
import { SYSTEM_ACTIVITIES_PATH } from "@/lib/navigation";
import { useYearRanges } from "@/lib/useYearRanges";

/** From a country or organization panel to its list on the Activities page. */
export function ActivitiesLink({
  filter,
  name,
  year,
}: {
  filter: Partial<ActivityFilters>;
  name: string;
  year: number;
}) {
  const here = usePathname().replace(/\/+$/, "") === SYSTEM_ACTIVITIES_PATH;
  const [, setFilters] = useActivityFilters();
  const years = useYearRanges().iatiActivities?.years ?? [];
  const filters = { ...NO_ACTIVITY_FILTERS, ...filter };
  const query = withActivityFilters(
    years.includes(year) ? `year=${year}` : "",
    filters,
  );
  return (
    <section className="space-y-2 border-t border-gray-200 pt-6">
      <FinancialPanelHeading>Activities</FinancialPanelHeading>
      <p className="text-sm text-gray-700">
        <Link
          href={`${SYSTEM_ACTIVITIES_PATH}/${query}`}
          className="text-un-blue-text underline underline-offset-2"
          onClick={(event) => {
            // On the page itself, only the filters change.
            if (!here || event.metaKey || event.ctrlKey || event.shiftKey)
              return;
            event.preventDefault();
            setFilters(filters, { closePanel: true });
          }}
        >
          {filter.country
            ? `Projects and activities in ${name}`
            : `Projects and activities of ${name}`}
        </Link>
        {filter.country && ", as published by six organizations"}
      </p>
    </section>
  );
}
