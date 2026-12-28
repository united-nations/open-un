import type { Metadata } from "next";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { notFound } from "next/navigation";
import { ActivitiesView } from "@/components/ActivitiesView";
import { ActivitiesMethodologyLink } from "@/components/Methodology";
import { PageBody } from "@/components/PageBody";
import { PageHeading } from "@/components/PageHeading";
import { PageSourceLink } from "@/components/PageSources";
import { RelatedDataPages } from "@/components/RelatedDataPages";
import { IATI_ORGANIZATIONS } from "@/lib/iatiActivities";
import { IATI_RETRIEVED } from "@/lib/iatiSource";
import { isRouteEnabled, SYSTEM_ACTIVITIES_PATH } from "@/lib/navigation";
import type { Entity } from "@/types";

export const metadata: Metadata = {
  title: "UN System activities",
  description:
    "Search the projects and programme activities that six UN organizations publish, by country, organization and sector.",
};

export default async function ActivitiesPage() {
  if (!isRouteEnabled(SYSTEM_ACTIVITIES_PATH)) notFound();
  const entities = JSON.parse(
    await readFile(
      path.join(process.cwd(), "public/data/entities.json"),
      "utf8",
    ),
  ) as Entity[];
  const names = Object.fromEntries(
    entities
      .filter(({ entity }) => IATI_ORGANIZATIONS.includes(entity))
      .map(({ entity, entity_long }) => [entity, entity_long]),
  );
  return (
    <>
      <PageHeading
        id="un-activities"
        title="What do six UN organizations do in each country?"
        description="Search the projects and programme activities that WFP, UNHCR, UNICEF, UNDP, WHO and FAO publish, with expenditure, description and, where available, a link to the organization’s own page. Other organizations are not included yet."
        sources={
          <>
            The organizations publish the data through the{" "}
            <PageSourceLink source="iati" /> (data retrieved{" "}
            <time dateTime={IATI_RETRIEVED.date}>{IATI_RETRIEVED.label}</time>).
          </>
        }
      />
      <PageBody>
        <ActivitiesView organizationNames={names} />
      </PageBody>
      <ActivitiesMethodologyLink />
      <RelatedDataPages page={SYSTEM_ACTIVITIES_PATH} />
    </>
  );
}
