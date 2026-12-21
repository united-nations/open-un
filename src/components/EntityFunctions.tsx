"use client";
import { usePanelLink } from "@/hooks/usePanelLink";
import {
  FinancialPanelHeading,
  FinancialPanelRankedRow,
  FinancialPanelBar,
} from "@un-eosg/ui/components/financial-panel-parts";
import { useFunctionExpenses } from "@/hooks/useFunctionExpenses";
import { UN_FUNCTIONS } from "@/lib/functions";
import {
  FunctionDefinitionsHint,
  FunctionInfo,
} from "@/components/FunctionDefinitionsHint";
import { formatBudget } from "@/lib/entities";

export function EntityFunctions({
  entity,
  year,
}: {
  entity: string;
  year: number;
}) {
  const panelLink = usePanelLink();
  const { data, error } = useFunctionExpenses();
  const amounts = data?.data.find((row) => row.year === year)?.entities[entity];
  if (!amounts)
    return (
      <section className="mt-4 space-y-2">
        <FinancialPanelHeading subheading>
          <FunctionDefinitionsHint>
            Expenditure by function
          </FunctionDefinitionsHint>
        </FinancialPanelHeading>
        <p className="text-sm text-slate-600">
          {error
            ? "Function data could not be loaded."
            : !data
              ? "Loading function data…"
              : year < 2018
                ? "The current CEB function classification is available from 2018."
                : "CEB does not report a function breakdown for this entity and year."}
        </p>
      </section>
    );
  const maximum = Math.max(1, ...Object.values(amounts).map(Math.abs));
  return (
    <section className="mt-4 space-y-2">
      <FinancialPanelHeading subheading>
        <FunctionDefinitionsHint>
          Expenditure by function
        </FunctionDefinitionsHint>
      </FinancialPanelHeading>
      {year < 2018 && (
        <p className="text-sm text-slate-600">
          Legacy classification; Other is not reassigned to the current
          functions.
        </p>
      )}
      {UN_FUNCTIONS.filter((item) => amounts[item.key] !== undefined).map(
        (item) => (
          // The row is one link and must not hold other controls: the
          // definition button stands before it.
          <div key={item.key} className="flex items-center gap-1">
            <FunctionInfo
              functionKey={item.key}
              className="shrink-0 [&>svg]:ms-0"
            />
            <div className="min-w-0 flex-1">
              <FinancialPanelRankedRow
                label={item.label}
                {...panelLink({ drawer: "function", value: item.key })}
                value={
                  amounts[item.key] === undefined
                    ? "—"
                    : formatBudget(amounts[item.key]!)
                }
              >
                <FinancialPanelBar
                  color={item.color}
                  percent={
                    (Math.max(0, amounts[item.key] ?? 0) / maximum) * 100
                  }
                />
              </FinancialPanelRankedRow>
            </div>
          </div>
        ),
      )}
    </section>
  );
}
