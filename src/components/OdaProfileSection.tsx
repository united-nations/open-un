"use client";

import { useCallback, useState } from "react";
import {
  FinancialPanelBar,
  FinancialPanelBreakdownRow,
  FinancialPanelHeading,
  FinancialPanelRankedRow,
  FinancialPanelTotalRow,
} from "@un-eosg/ui/components/financial-panel-parts";
import { PageSourceLink } from "@/components/PageSources";
import { usePanelLink } from "@/hooks/usePanelLink";
import { useYearResource } from "@/hooks/useYearResource";
import { loadYearData } from "@/lib/data";
import { formatBudget } from "@/lib/entities";
import type { OdaYear } from "@/lib/odaEarmarked";
import { useYearRanges } from "@/lib/useYearRanges";

const COLOR = "var(--color-un-blue)";
const NO_COUNTRY_COLOR = "var(--color-gray-400)";
const FIRST_ROWS = 10;

/**
 * Where a donor government directs the development assistance that it earmarks
 * through UN organizations. Part of the contributions that the panel shows
 * from another source, so the two are never added. Silent for contributors
 * and years without OECD data.
 */
export function OdaProfileSection({
  name,
  year,
}: {
  name: string;
  year: number;
}) {
  const available = useYearRanges().odaEarmarked?.years.includes(year) ?? false;
  const load = useCallback(
    () => loadYearData<OdaYear>("oda-earmarked", year),
    [year],
  );
  const { value, error } = useYearResource<OdaYear | null>(
    String(year),
    null,
    !available,
    load,
    null,
  );
  const [showAll, setShowAll] = useState(false);
  const panelLink = usePanelLink();
  if (error)
    return (
      <p role="status" className="text-sm text-gray-600">
        Development assistance data could not be loaded.
      </p>
    );
  const donor = value?.donors[name];
  if (!value || !donor) return null;
  const withoutCountry: [string, number][] = [
    ["Regional", donor.regional],
    ["Not specified", donor.unspecified],
  ];
  const noCountry = donor.regional + donor.unspecified;
  // One scale for both lists, so that their bars compare.
  const maximum = Math.max(
    1,
    donor.regional,
    donor.unspecified,
    ...donor.countries.map(([, amount]) => amount),
    ...donor.sectors.map(([, amount]) => amount),
  );
  const width = (amount: number) => (Math.max(0, amount) / maximum) * 100;
  return (
    <section
      className="space-y-6 border-t border-gray-200 pt-6"
      data-oda-section
    >
      <div className="space-y-2">
        <FinancialPanelHeading>
          Development assistance earmarked through the UN
        </FinancialPanelHeading>
        <p className="text-xs leading-relaxed text-gray-600">
          Official development assistance that {name} gave through UN
          organizations for a specific purpose, from{" "}
          <PageSourceLink source="oecdMultilateral" />. It overlaps with the
          contributions above. Do not add the two.
        </p>
        <FinancialPanelTotalRow
          label={`Total ${year}`}
          value={formatBudget(donor.total)}
        />
      </div>
      <section className="space-y-2">
        <FinancialPanelHeading subheading>By country</FinancialPanelHeading>
        {noCountry > 0 && (
          <p className="text-xs text-gray-600">
            {formatBudget(noCountry)} of the {formatBudget(donor.total)} names
            no single country.
          </p>
        )}
        {(showAll ? donor.countries : donor.countries.slice(0, FIRST_ROWS)).map(
          ([iso3, amount]) => (
            <FinancialPanelRankedRow
              key={iso3}
              label={value.countries[iso3]}
              value={formatBudget(amount)}
              {...panelLink({ drawer: "country", value: iso3 })}
            >
              <FinancialPanelBar percent={width(amount)} color={COLOR} />
            </FinancialPanelRankedRow>
          ),
        )}
        {donor.countries.length > FIRST_ROWS && (
          <button
            type="button"
            className="mt-2 text-xs text-gray-600 underline hover:text-gray-900"
            onClick={() => setShowAll(!showAll)}
          >
            {showAll
              ? "Show fewer"
              : `Show all ${donor.countries.length} countries`}
          </button>
        )}
        {withoutCountry
          .filter(([, amount]) => amount !== 0)
          .map(([label, amount]) => (
            <FinancialPanelRankedRow
              key={label}
              label={label}
              value={formatBudget(amount)}
              href={null}
            >
              <FinancialPanelBar
                percent={width(amount)}
                color={NO_COUNTRY_COLOR}
              />
            </FinancialPanelRankedRow>
          ))}
      </section>
      <section className="space-y-2">
        <FinancialPanelHeading subheading>By sector</FinancialPanelHeading>
        {donor.sectors.map(([key, amount]) => (
          <FinancialPanelBreakdownRow
            key={key}
            label={value.sectors[key]}
            value={formatBudget(amount)}
            percent={width(amount)}
            color={COLOR}
          />
        ))}
      </section>
    </section>
  );
}
