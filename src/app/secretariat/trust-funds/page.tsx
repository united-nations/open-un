import { RelatedDataPages } from "@/components/RelatedDataPages";
import { SHOW_ADDITIONAL_TRUST_FUNDS } from "@/lib/featureFlags";
import { PageSourceLink } from "@/components/PageSources";
import type { Metadata } from "next";
import { SecretariatMethodologyLink } from "@/components/Methodology";
import { PageBody } from "@/components/PageBody";
import { PageHeading } from "@/components/PageHeading";
import { BudgetTreemap } from "@/components/BudgetTreemap";

export const metadata: Metadata = {
  title: "UN Secretariat Extrabudgetary Resources",
  description: SHOW_ADDITIONAL_TRUST_FUNDS
    ? "Explore UN Secretariat trust-fund accounts and separately reported extrabudgetary expenditure."
    : "Explore UN Secretariat trust-fund accounts and expenditure.",
};

const TRUST_FUND_SCOPE =
  "This page shows expenditure from UN Secretariat trust funds, one part of the Secretariat’s extrabudgetary resources. Trust funds support specific activities through contributions set aside for those purposes. Only entities that report through the schedules of individual trust funds are included here.";

export default function TrustFundsPage() {
  return (
    <>
      <PageHeading
        sources={
          <>
            Expenditure figures come from the{" "}
            <PageSourceLink source="trustFunds" />.
            {SHOW_ADDITIONAL_TRUST_FUNDS &&
              " Separate entity figures cite their own reports."}
          </>
        }
        id="trust-fund-expenditure"
        title={
          SHOW_ADDITIONAL_TRUST_FUNDS
            ? "How are trust funds and other extrabudgetary resources used?"
            : "How are UN Secretariat trust funds used?"
        }
        description={
          SHOW_ADDITIONAL_TRUST_FUNDS
            ? `${TRUST_FUND_SCOPE} Separate views add extrabudgetary resources that UNEP, UNODC, UN-Habitat and ITC report in their own financial reports.`
            : TRUST_FUND_SCOPE
        }
      />
      <PageBody>
        {/* One element for the chart and its panel (see panelFocusPath). */}
        <div>
          <BudgetTreemap
            dataset="budget-trust-funds"
            hashPrefix="trust-fund"
            activeFundingSources={["extrabudgetary"]}
            trustFundLevel="fund"
          />
        </div>
      </PageBody>
      <SecretariatMethodologyLink page="trust-funds" />
      <RelatedDataPages page="/secretariat/trust-funds" />
    </>
  );
}
