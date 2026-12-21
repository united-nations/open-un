import { SystemPageSources } from "@/components/PageSources";
import type { Metadata } from "next";
import { FUNCTIONS_CHART } from "@/lib/functions";
import { PageBody } from "@/components/PageBody";
import { PageHeading } from "@/components/PageHeading";
import { CebMethodologyLink } from "@/components/Methodology";
import {
  FunctionsChart,
  FunctionsTrendsChart,
} from "@/components/FunctionsChart";

export const metadata: Metadata = {
  title: "UN System Functions",
  description:
    "Explore UN System expenditure across the four CEB functions and trends from 2011 (current classification from 2018).",
};

export default function SystemFunctionsPage() {
  return (
    <>
      <PageHeading
        sources={<SystemPageSources />}
        id="functions"
        title="Which functions do funds support?"
        description="UN organizations work on development, humanitarian assistance, peace operations and global issues. Compare expenditure across these areas and see how it changes over time."
      />
      <PageBody>
        {/* Owns its panels, also those that PanelHosts opens. */}
        <div id={FUNCTIONS_CHART}>
          <FunctionsChart />
        </div>
        <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-2">
          <FunctionsTrendsChart />
        </div>
      </PageBody>
      <CebMethodologyLink tab="functions" />
    </>
  );
}
