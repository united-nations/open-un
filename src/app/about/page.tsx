import { CebPeacekeepingTimingNote } from "@/components/CebPeacekeepingTimingNote";
import type { Metadata } from "next";
import { DISCLAIMER_PARAGRAPHS, UN_TERMS_OF_USE } from "@/lib/disclaimer";
import { SectionHeading } from "@/components/ContentHeading";
import { PageBody } from "@/components/PageBody";
import { PageTitle } from "@/components/PageHeading";
import { PageSourceLink } from "@/components/PageSources";
import { CebNotes } from "@/components/CebNotes";
import { CEB_ASSESSMENTS_SECTION } from "@/lib/cebAssessments";
import {
  SHOW_ACTIVITIES,
  SHOW_ADDITIONAL_TRUST_FUNDS,
  SHOW_ODA,
  SHOW_PEACE_OPERATIONS,
  SHOW_POOLED_FUNDS,
  SHOW_REGULAR_BUDGET_OUTSTANDING,
  SHOW_STAFF,
  SHOW_UNINFO,
} from "@/lib/featureFlags";
import cebMethodology from "../../../data/ceb-methodology.json";
import cebSource from "../../../public/data/ceb-source.json";
import { IATI_RETRIEVED, ODA_RETRIEVED } from "@/lib/iatiSource";
import { UNINFO_RETRIEVED } from "@/lib/uninfoSource";
function longDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export const metadata: Metadata = {
  title: "Sources and methodology",
  description: "Data sources, reporting notes and disclaimer for Open UN.",
};

export default function AboutPage() {
  return (
    <PageBody className="pt-8 md:pt-10">
      <div className="max-w-prose">
        <PageTitle className="mb-2">Sources and methodology</PageTitle>
        <p className="mb-8 leading-relaxed text-gray-700">
          Open UN brings together figures from UN organizations. Follow the
          source links to explore their data and reports.
        </p>
        <section
          className="space-y-3 text-sm leading-relaxed text-gray-600"
          aria-labelledby="system-sources"
        >
          <SectionHeading id="system-sources">UN System sources</SectionHeading>
          <p id="ceb-methodology" className="scroll-mt-20">
            The UN System Chief Executives Board for Coordination (CEB)
            publishes <PageSourceLink source="ceb" />.{" "}
            {cebMethodology.introduction} The data was retrieved on{" "}
            {longDate(cebSource.retrievedAt)}.
          </p>
          <CebNotes />
          <p id={CEB_ASSESSMENTS_SECTION} className="scroll-mt-20">
            CEB publishes{" "}
            <PageSourceLink
              source="cebAssessments"
              label="assessments and receipts"
            />{" "}
            and reports outstanding balances in its{" "}
            <PageSourceLink source="financialSituationTable" />. IRMCT is not
            shown, because its payment data is unavailable. For some earlier
            years, some payment amounts are not reported; in each year they
            concern less than 1% of total assessments.
          </p>
          <CebPeacekeepingTimingNote />
          {SHOW_STAFF && (
            <p id="personnel-methodology" className="scroll-mt-20">
              <PageSourceLink source="personnel" /> gives year-end staff counts
              by organization and duty station.
            </p>
          )}
          {SHOW_UNINFO && (
            <p id="uninfo-methodology" className="scroll-mt-20">
              UN country teams report resources and activities under their
              Cooperation Frameworks in <PageSourceLink source="uninfo" />. It
              covers programme countries. The data was retrieved on{" "}
              {UNINFO_RETRIEVED.label}.
            </p>
          )}
          {SHOW_POOLED_FUNDS && (
            <>
              <p id="pooled-funds-methodology" className="scroll-mt-20">
                The <PageSourceLink source="mptf" /> publishes contributions,
                transfers and expenditure by fund.
              </p>
              <p id="ocha-pooled-funds-methodology" className="scroll-mt-20">
                The <PageSourceLink source="ocha" /> publishes contributions and
                allocations for humanitarian pooled funds. The two portfolios
                overlap.
              </p>
            </>
          )}
          {SHOW_ACTIVITIES && (
            <p id="iati-methodology" className="scroll-mt-20">
              Organizations publish their activities through the{" "}
              <PageSourceLink source="iati" />. The site shows six organizations
              whose files give expenditure by country for 2024 and 2025. The
              data was retrieved on {IATI_RETRIEVED.label}.
            </p>
          )}
          {SHOW_ODA && (
            <p id="oda-methodology" className="scroll-mt-20">
              Donor governments report official development assistance (ODA) to
              the OECD. The contributor panels show the part that they earmark
              through UN organizations, by country and sector, from the{" "}
              <PageSourceLink source="oecdMultilateral" />. The data was
              retrieved on {ODA_RETRIEVED.label}.
            </p>
          )}
        </section>
        <section
          className="mt-8 space-y-3 border-t border-gray-200 pt-4 text-sm leading-relaxed text-gray-600"
          aria-labelledby="secretariat-methodology"
        >
          <SectionHeading id="secretariat-methodology">
            UN Secretariat sources
          </SectionHeading>
          <p id="secretariat-overview" className="scroll-mt-20">
            The Secretariat compiles figures by entity and priority for the{" "}
            <PageSourceLink
              source="annualReport"
              label="Secretary-General’s annual report"
            />
            .
            {SHOW_PEACE_OPERATIONS &&
              " The Peace Operations page uses its mission figures."}
          </p>
          <p id="secretariat-programme-budget" className="scroll-mt-20">
            The Fifth Committee lists the{" "}
            <PageSourceLink source="programmeBudget" /> by budget section.
          </p>
          <p id="secretariat-peacekeeping-budget" className="scroll-mt-20">
            Explore peacekeeping budgets and performance reports through the{" "}
            <PageSourceLink source="peacekeepingSession" />. Peacekeeping
            budgets follow their own cycle, from 1 July to 30 June, not the
            calendar year.
          </p>
          <p
            id="secretariat-programme-budget-contributors"
            className="scroll-mt-20"
          >
            The General Assembly adopts the scale of assessments on the advice
            of its Committee on Contributions. The UN Secretariat issues the{" "}
            <PageSourceLink
              source="regularAssessments"
              label="regular-budget"
            />{" "}
            and{" "}
            <PageSourceLink
              source="peacekeepingAssessments"
              label="peacekeeping assessment circulars"
            />
            . The circulars and the <PageSourceLink source="honourRoll" /> are
            on the Committee on Contributions website.
            {SHOW_REGULAR_BUDGET_OUTSTANDING && (
              <>
                {" "}
                The UN Secretariat gives outstanding balances in its{" "}
                <PageSourceLink
                  source="financialSituation"
                  label="financial situation presentations"
                />
                .
              </>
            )}
          </p>
          <p id="secretariat-trust-funds" className="scroll-mt-20">
            The Secretariat publishes{" "}
            <PageSourceLink
              source="trustFunds"
              label="individual trust fund schedules"
            />{" "}
            with its Volume I financial statements.
            {SHOW_ADDITIONAL_TRUST_FUNDS &&
              " The Extrabudgetary pages also cite separate entity reports."}
          </p>
        </section>
        <section
          aria-labelledby="reading-the-data"
          className="mt-8 space-y-3 border-t border-gray-200 pt-4 text-sm leading-relaxed text-gray-600"
        >
          <SectionHeading id="reading-the-data">
            Reading the data
          </SectionHeading>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              Figures are shown as the source datasets and official reports give
              them. Where a figure comes from a different official document, the
              detail panels and downloads give that document.
            </li>
            <li>
              Totals are sums of the source figures. Where the parts and the
              reported total differ, the difference is a labelled balance, such
              as “Other”, “Unattributed” or “Not specified”.
            </li>
            <li>
              Some figures are extracted from source documents automatically.
              The detail panels link to the document for each figure.
            </li>
            <li>
              Amounts are in nominal US dollars. A figure that the source prints
              in another currency keeps that currency. Sums with US dollar
              amounts use the rate that the budget document applies to the same
              year’s expenditure.
            </li>
            <li>A gap means that the source has no figure.</li>
            <li>
              CEB totals are gross and can count transfers between organizations
              twice.
            </li>
            <li>
              The sources measure different things, for example accounting
              expenses, budget expenditure or contributions. Do not add figures
              from different pages.
            </li>
          </ul>
        </section>
        <section
          id="disclaimer"
          className="mt-8 scroll-mt-20 space-y-3 border-t border-gray-200 pt-4"
          aria-labelledby="disclaimer-title"
        >
          <SectionHeading id="disclaimer-title" anchor="disclaimer">
            Disclaimer
          </SectionHeading>
          <div className="space-y-3 text-sm leading-relaxed text-gray-600">
            {DISCLAIMER_PARAGRAPHS.map((text) => (
              <p key={text}>{text}</p>
            ))}
            <p>
              See the{" "}
              <a
                className="underline underline-offset-2"
                href={UN_TERMS_OF_USE.href}
              >
                {UN_TERMS_OF_USE.label}
              </a>
              .
            </p>
          </div>
        </section>
      </div>
    </PageBody>
  );
}
