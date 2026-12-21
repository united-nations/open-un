import { RelatedDataPages } from "@/components/RelatedDataPages";
import { SystemPageSources } from "@/components/PageSources";
import type { Metadata } from "next";
import { OrganizationsOverview } from "@/components/OrganizationsOverview";
import { SystemFlows } from "@/components/SystemFlows";
import { WideScreenOnly } from "@/components/WideScreenOnly";
import { EntityTrendsChart } from "@/components/EntityTrendsChart";
import { PersonnelWorkforceTrendsChart } from "@/components/PersonnelWorkforceTrendsChart";
import { CebMethodologyLink } from "@/components/Methodology";
import { PageBody } from "@/components/PageBody";
import { PageHeading } from "@/components/PageHeading";
import { SHOW_STAFF } from "@/lib/featureFlags";
import Link from "next/link";
import { RelatedPageNote } from "@/components/RelatedPageNote";
import { SYSTEM_ASSESSMENTS_PATH } from "@/lib/navigation";
import { ASSESSMENT_GROUP, pageHref, viewSearch } from "@/lib/viewParams";

const byOrganization = viewSearch(ASSESSMENT_GROUP, "organizations");

export const metadata: Metadata = {
  title: "UN System Organizations",
  description:
    "Explore UN System organizations’ revenue and expenditure, including revenue sources" +
    (SHOW_STAFF
      ? ", expenditure breakdowns, and staffing."
      : " and expenditure breakdowns."),
};

export default function SystemOrganizationsPage() {
  return (
    <>
      <PageHeading
        sources={<SystemPageSources personnel />}
        id="entities"
        title={
          SHOW_STAFF
            ? "How are UN organizations funded and staffed?"
            : "How are UN organizations funded?"
        }
        description={`The UN System brings together agencies, funds, programmes and the Secretariat. Compare their revenue, expenditure${SHOW_STAFF ? " and staff" : ""}, and see how these change over time.`}
      />
      <PageBody>
        <OrganizationsOverview
          revenueNote={
            <RelatedPageNote
              href={SYSTEM_ASSESSMENTS_PATH}
              search={byOrganization}
            >
              Assessed contributions count as revenue in the year they are due,
              whether or not they are paid. The{" "}
              <Link href={pageHref(SYSTEM_ASSESSMENTS_PATH, byOrganization)}>
                Assessed Contributions page
              </Link>{" "}
              shows payments and outstanding balances by organization.
            </RelatedPageNote>
          }
        >
          <p>
            The groups in the chart follow the{" "}
            <a
              href="https://systemchart.un.org/"
              target="_blank"
              rel="noopener noreferrer"
            >
              UN System Chart
            </a>
            . The relevant rules of the organization concerned should be
            consulted in order to establish the legal status, functions, and
            reporting lines of each entity.
          </p>
        </OrganizationsOverview>
        <div className="mt-12">
          <EntityTrendsChart />
        </div>
        {SHOW_STAFF && (
          <div className="mt-12 grid gap-8 lg:grid-cols-2 lg:gap-6">
            <PersonnelWorkforceTrendsChart />
          </div>
        )}
        <WideScreenOnly note="The financial flow diagram needs a wider screen. Open this page on a tablet or computer to see it.">
          <SystemFlows />
        </WideScreenOnly>
      </PageBody>
      <CebMethodologyLink tab="organizations" />
      <RelatedDataPages page="/system/organizations" />
    </>
  );
}
