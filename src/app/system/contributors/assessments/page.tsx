import { RelatedDataPages } from "@/components/RelatedDataPages";
import { SectionHeading, ChartHeading } from "@/components/ContentHeading";
import type { Metadata } from "next";
import Link from "next/link";
import { PageBody } from "@/components/PageBody";
import { PageHeading } from "@/components/PageHeading";
import { PageSourceLink } from "@/components/PageSources";
import { AssessmentsMethodologyLink } from "@/components/Methodology";
import { CebAssessmentsTreemap } from "@/components/CebAssessmentsTreemap";
import { CebSystemAssessmentTrends } from "@/components/CebAssessmentTrendsChart";
import { CebAssessmentOutstandingChart } from "@/components/CebAssessmentOutstandingChart";
import { CebAssessmentOutstandingTrendsChart } from "@/components/CebAssessmentOutstandingTrendsChart";
import { CebAssessmentSidebars } from "@/components/CebAssessmentSidebars";
import {
  CEB_ASSESSMENTS_CHART,
  CEB_ASSESSMENTS_SECTION,
  CEB_OUTSTANDING_CHART,
} from "@/lib/cebAssessments";
import {
  SYSTEM_ASSESSMENTS_PATH,
  SYSTEM_CONTRIBUTORS_PATH,
} from "@/lib/navigation";
import { RelatedPageNote } from "@/components/RelatedPageNote";
import { CebAssessmentGroupNote } from "@/components/CebAssessmentGroupNote";
import { ORGANIZATION_MEASURE, pageHref, viewSearch } from "@/lib/viewParams";

const SYSTEM_ORGANIZATIONS_PATH = "/system/organizations";
const revenue = viewSearch(ORGANIZATION_MEASURE, "revenue");

const CEB_OUTSTANDING_SECTION = "ceb-assessments-outstanding";

export const metadata: Metadata = {
  title: "UN System Assessed Contributions",
  description:
    "Explore assessments payable, payments received and reported outstanding balances by contributor and UN organization.",
};

export default function SystemAssessmentsPage() {
  return (
    <>
      <PageHeading
        title="To what extent are assessed contributions paid?"
        description={
          <>
            Many UN organizations are financed partly by assessed contributions:
            amounts that each member must pay, as set by the organization’s
            governing body, usually with an agreed scale. See how much was
            assessed, how much was paid and which balances are reported as
            outstanding, by contributor and organization.
          </>
        }
        sources={
          <>
            Assessments and payments come from{" "}
            <PageSourceLink
              source="cebAssessments"
              label="CEB Financial Statistics"
            />
            ; outstanding balances come from{" "}
            <Link
              href="/about/#ceb-assessments"
              className="underline underline-offset-2"
            >
              CEB’s financial-situation reports
            </Link>
            .
          </>
        }
      />
      <PageBody>
        <CebAssessmentSidebars />
        <section
          id={CEB_ASSESSMENTS_SECTION}
          className="scroll-mt-40 space-y-3"
          aria-labelledby="assessment-chart-title"
        >
          <SectionHeading
            id="assessment-chart-title"
            anchor={CEB_ASSESSMENTS_SECTION}
          >
            Assessed contributions and payments
          </SectionHeading>
          <div id={CEB_ASSESSMENTS_CHART}>
            <CebAssessmentsTreemap />
          </div>
          <CebAssessmentGroupNote
            contributors={
              <RelatedPageNote href={SYSTEM_CONTRIBUTORS_PATH}>
                Assessed contributions are one part of the financing of UN
                organizations. Organizations also receive voluntary
                contributions and revenue from other activities. The{" "}
                <Link href={SYSTEM_CONTRIBUTORS_PATH}>
                  Contributors overview
                </Link>{" "}
                shows all of them, by contributor and financing instrument.
              </RelatedPageNote>
            }
            organizations={
              <RelatedPageNote
                href={SYSTEM_ORGANIZATIONS_PATH}
                search={revenue}
              >
                Assessed contributions are one part of the revenue of UN
                organizations. Organizations also receive voluntary
                contributions and revenue from other activities. The{" "}
                <Link href={pageHref(SYSTEM_ORGANIZATIONS_PATH, revenue)}>
                  Organizations page
                </Link>{" "}
                shows the revenue of each organization by financing instrument.
              </RelatedPageNote>
            }
          />
          <div className="mt-8 grid items-start gap-8 border-t border-gray-200 pt-4 lg:grid-cols-2">
            <section
              aria-labelledby="assessment-trends-title"
              className="min-w-0 space-y-3"
            >
              <ChartHeading as="h3" id="assessment-trends-title">
                Reported assessments and payments over time
              </ChartHeading>
              <CebSystemAssessmentTrends />
            </section>
          </div>
        </section>
        <section
          id={CEB_OUTSTANDING_SECTION}
          className="mt-8 scroll-mt-40 space-y-3 border-t border-gray-200 pt-4"
          aria-labelledby="outstanding-section-title"
        >
          <SectionHeading
            id="outstanding-section-title"
            anchor={CEB_OUTSTANDING_SECTION}
          >
            Outstanding assessments
          </SectionHeading>
          <div className="grid items-start gap-8 lg:grid-cols-2">
            <div id={CEB_OUTSTANDING_CHART} className="min-w-0">
              <CebAssessmentOutstandingChart />
            </div>
            <CebAssessmentOutstandingTrendsChart />
          </div>
        </section>
      </PageBody>
      <AssessmentsMethodologyLink />
      <RelatedDataPages page={SYSTEM_ASSESSMENTS_PATH} />
    </>
  );
}
