import { RelatedDataPages } from "@/components/RelatedDataPages";
import type { Metadata } from "next";
import { SecretariatMethodologyLink } from "@/components/Methodology";
import { PageBody } from "@/components/PageBody";
import { PageHeading } from "@/components/PageHeading";
import { PageSourceLink } from "@/components/PageSources";
import { SecretariatFlows } from "@/components/SecretariatFlows";
import { WideScreenOnly } from "@/components/WideScreenOnly";
import { SecretariatOverviewTrends } from "@/components/SecretariatOverviewTrends";
import { secretariatTrendRows } from "@/lib/staticTrendData";
import { SecretariatOverview } from "@/components/SecretariatOverview";

export const metadata: Metadata = {
  title: "UN Secretariat Financials",
  description:
    "Explore the expenditure of UN Secretariat entities by priority area.",
};

export default async function SecretariatPage() {
  const trends = await secretariatTrendRows();
  return (
    <>
      <PageHeading
        id="priorities"
        title="How do UN Secretariat entities use their resources?"
        description="The Secretariat includes departments, offices and missions. Explore their expenditure across priority areas and see how it changes over time."
        sources={
          <>
            This simplified overview is based on data from the{" "}
            <PageSourceLink source="annualReport" />.
          </>
        }
      />
      <PageBody>
        {/* One element for the chart and its panel (see panelFocusPath). */}
        <div>
          <SecretariatOverview />
        </div>
        <SecretariatOverviewTrends series={trends} />
        <WideScreenOnly note="The financial flow diagram needs a wider screen. Open this page on a tablet or computer to see it.">
          <SecretariatFlows />
        </WideScreenOnly>
      </PageBody>
      <SecretariatMethodologyLink page="overview" />
      <RelatedDataPages page="/secretariat" />
    </>
  );
}
