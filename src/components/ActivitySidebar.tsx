"use client";

import { ExternalLink } from "lucide-react";
import { FinancialDetailPanel } from "@un-eosg/ui/components/financial-detail-panel";
import {
  FinancialPanelBreakdownRow,
  FinancialPanelGoalBadge,
  FinancialPanelHeading,
  FinancialPanelTotalRow,
} from "@un-eosg/ui/components/financial-panel-parts";
import { typography } from "@un-eosg/ui/typography";
import { DetailDrawer, DrawerTitle } from "@/components/DetailDrawer";
import { ExpandableText } from "@/components/ExpandableText";
import { SidebarControls } from "@/components/SidebarControls";
import { useActivityDetail } from "@/hooks/useIatiActivities";
import { rowLink, usePanelLink } from "@/hooks/usePanelLink";
import { DRAWERS } from "@/lib/deepLinks";
import { formatBudget } from "@/lib/entities";
import {
  ACTIVITY_STATUS,
  type ActivitiesYear,
  type ActivityDetail,
} from "@/lib/iatiActivities";
import { getSDGColor, getSDGLabel } from "@/lib/sdgs";
import { useYearRanges } from "@/lib/useYearRanges";

const TITLE_ID = "activity-title";

const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

/** The record as other sites show it; the address needs no key. */
const dPortalHref = (id: string) =>
  `https://d-portal.org/ctrack.html#view=act&aid=${encodeURIComponent(id)}`;

export function ActivitySidebar({
  id,
  countries,
  organizationNames,
  onClose,
}: {
  id: string;
  countries: ActivitiesYear["countries"];
  organizationNames: Record<string, string>;
  onClose: () => void;
}) {
  const { value: activity, loading, error } = useActivityDetail(id);
  return (
    <DetailDrawer
      titleId={TITLE_ID}
      onClose={onClose}
      swipeToClose
      className="overflow-hidden sm:w-2/3 sm:min-w-[400px] md:w-1/2 lg:w-1/3 lg:min-w-[500px]"
    >
      <FinancialDetailPanel
        titleId={TITLE_ID}
        className="sm:w-full"
        contentClassName="sidebar-scroll-content"
        title={<DrawerTitle>{activity?.title ?? "Activity"}</DrawerTitle>}
        subtitle={activity && `Activity of ${activity.organization}`}
        controls={
          <SidebarControls
            shareHash={`${DRAWERS.activity.hash}=${encodeURIComponent(id)}`}
            onClose={onClose}
            closeLabel="Close activity details"
          />
        }
      >
        {activity ? (
          <ActivityContent
            id={id}
            activity={activity}
            countryName={
              countries.find(([iso3]) => iso3 === activity.country)?.[1] ??
              activity.country
            }
            organizationName={
              organizationNames[activity.organization] ?? activity.organization
            }
          />
        ) : (
          <p role="status" className="text-sm text-gray-600">
            {loading
              ? "Loading activity…"
              : error
                ? "The activity could not be loaded. Please reload to try again."
                : "This activity is not in the data. It may have no expenditure in the years shown, or the organization may have changed its number."}
          </p>
        )}
      </FinancialDetailPanel>
    </DetailDrawer>
  );
}

function ActivityContent({
  id,
  activity,
  countryName,
  organizationName,
}: {
  id: string;
  activity: ActivityDetail;
  countryName?: string;
  organizationName: string;
}) {
  const panelLink = usePanelLink();
  const years = useYearRanges().iatiActivities?.years ?? [];
  const facts: [label: string, value: React.ReactNode][] = [
    [
      "Organization",
      <PanelLink
        key="organization"
        {...rowLink(
          panelLink({ drawer: "organization", value: activity.organization }),
        )}
      >
        {organizationName}
      </PanelLink>,
    ],
  ];
  if (activity.country)
    facts.push([
      "Country or area",
      <PanelLink
        key="country"
        {...rowLink(panelLink({ drawer: "country", value: activity.country }))}
      >
        {countryName}
      </PanelLink>,
    ]);
  if (activity.status && ACTIVITY_STATUS[activity.status])
    facts.push(["Status", ACTIVITY_STATUS[activity.status]]);
  if (activity.start) facts.push(["Start", longDate(activity.start)]);
  if (activity.end) facts.push(["End", longDate(activity.end)]);
  return (
    <div className="space-y-6">
      {activity.page && (
        <OutsideLink href={activity.page}>
          More on the {activity.organization} website
        </OutsideLink>
      )}
      {activity.description && (
        <ExpandableText className="text-sm leading-relaxed text-gray-700">
          {activity.description}
        </ExpandableText>
      )}
      <section className="space-y-2">
        <FinancialPanelHeading>Expenditure by year</FinancialPanelHeading>
        {[...years].reverse().map((year) => (
          <FinancialPanelTotalRow
            key={year}
            label={year}
            value={
              activity.amounts[year] === undefined
                ? "None reported"
                : formatBudget(activity.amounts[year])
            }
          />
        ))}
      </section>
      <dl className={`space-y-2 ${typography.body}`}>
        {facts.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-6 text-sm">
            <dt className="shrink-0 text-gray-600">{label}</dt>
            <dd className="min-w-0 text-end text-gray-900">{value}</dd>
          </div>
        ))}
      </dl>
      {activity.sectors.length > 0 && (
        <section className="space-y-2">
          <FinancialPanelHeading>Sectors</FinancialPanelHeading>
          {activity.sectors.map(([name, share]) => (
            <FinancialPanelBreakdownRow
              key={name}
              label={name}
              value={`${Math.round(share)}%`}
              percent={share}
              color="var(--color-un-blue)"
            />
          ))}
        </section>
      )}
      {activity.sdgs && (
        <section className="space-y-2">
          <FinancialPanelHeading>
            Sustainable Development Goals
          </FinancialPanelHeading>
          <ul className="space-y-1.5">
            {activity.sdgs.map((goal) => (
              <li key={goal} className="flex items-center gap-2 text-sm">
                <FinancialPanelGoalBadge
                  label={String(goal)}
                  color={getSDGColor(goal)}
                />
                {getSDGLabel(goal)}
              </li>
            ))}
          </ul>
        </section>
      )}
      {activity.funders && (
        <section className="space-y-2">
          <FinancialPanelHeading>Funded by</FinancialPanelHeading>
          <p className="text-xs text-gray-600">
            Names as {activity.organization} publishes them. The data does not
            give the amount from each.
          </p>
          <ExpandableText className="text-sm text-gray-700">
            <ul className="space-y-1">
              {activity.funders.map((name) => (
                <li key={name}>{name}</li>
              ))}
              {activity.moreFunders && (
                <li className="text-gray-600">
                  {activity.moreFunders} more in the full record
                </li>
              )}
            </ul>
          </ExpandableText>
        </section>
      )}
      <section className="space-y-1.5 border-t border-gray-200 pt-4 text-xs text-gray-600">
        {activity.sourceTitle && (
          <p>Title in the source: {activity.sourceTitle}</p>
        )}
        <p className="break-all">Activity number: {id}</p>
        <OutsideLink href={dPortalHref(id)} small>
          Full record on d-portal
        </OutsideLink>
      </section>
    </div>
  );
}

function PanelLink(props: React.ComponentProps<"a">) {
  return (
    <a {...props} className="text-un-blue-text underline underline-offset-2" />
  );
}

function OutsideLink({
  href,
  children,
  small = false,
}: {
  href: string;
  children: React.ReactNode;
  small?: boolean;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center gap-1.5 text-un-blue-text hover:underline ${small ? "" : "text-sm font-medium"}`}
    >
      {children}
      <ExternalLink className="size-3.5" aria-hidden="true" />
    </a>
  );
}
