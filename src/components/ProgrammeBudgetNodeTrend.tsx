"use client";

import { useEffect, useState } from "react";
import {
  FUNDING_SOURCE_TREND_SERIES,
  SidebarStackedTrend,
  type FinancingInstrumentDataPoint,
} from "@/components/SidebarStackedTrend";
import { budgetFundingPoint } from "@/lib/budgetFunding";
import { budgetTrendSources } from "@/lib/budgetTrendSources";
import { loadYearData } from "@/lib/data";
import { budgetBasisBreakNote, budgetMeasureLabel } from "@/lib/budgetMeasure";
import type { BudgetData, BudgetNode } from "@/types";

function matchBudgetNode(
  nodes: BudgetNode[],
  target: BudgetNode,
): BudgetNode | undefined {
  const exact = nodes.find((node) => node.id === target.id);
  if (exact) return exact;

  if (target.tier === "whole") {
    return nodes.find((node) => node.tier === "whole");
  }
  if (target.tier === "part" && target.code) {
    return nodes.find(
      (node) => node.tier === "part" && node.code === target.code,
    );
  }
  if (target.tier === "section" && target.code) {
    return nodes.find(
      (node) => node.tier === "section" && node.code === target.code,
    );
  }

  const entityId = target.entity?.id;
  if (entityId) {
    const sameTier = nodes.filter(
      (node) => node.entity?.id === entityId && node.tier === target.tier,
    );
    if (sameTier.length === 1) return sameTier[0];
    const sameParent = sameTier.find(
      (node) => node.parentId === target.parentId,
    );
    if (sameParent) return sameParent;
  }

  const acronym = target.entity?.acronym;
  if (acronym) {
    const sameAcronym = nodes.filter(
      (node) =>
        node.entity?.acronym === acronym &&
        node.tier === target.tier &&
        node.parentId === target.parentId,
    );
    if (sameAcronym.length === 1) return sameAcronym[0];
  }

  return undefined;
}

export function ProgrammeBudgetNodeTrend({
  node,
  dataset,
  years,
}: {
  node: BudgetNode;
  dataset: string;
  years: number[];
}) {
  const [data, setData] = useState<FinancingInstrumentDataPoint[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [basisNote, setBasisNote] = useState<string | undefined>(undefined);
  const [sourceFiles, setSourceFiles] = useState<
    Record<string, { file: BudgetData; node: BudgetNode }>
  >({});
  const yearKey = years.join(",");

  useEffect(() => {
    let active = true;
    Promise.all(
      years.map((year) =>
        loadYearData<BudgetData>(dataset, year).then((file) => ({
          year,
          file,
        })),
      ),
    )
      .then((rows) => {
        if (!active) return;
        const sources: Record<string, { file: BudgetData; node: BudgetNode }> =
          {};
        // One measure per stage. The recosting basis of proposed files can
        // differ between editions: the label names the measure, and a note
        // below the chart names the basis of each run of years.
        const measures = new Set(
          rows.map(({ file }) => budgetMeasureLabel(file.meta).split(",")[0]),
        );
        if (measures.size !== 1)
          throw new Error(
            `${dataset}: mixed measures ${[...measures].join("; ")}`,
          );
        setBasisNote(
          budgetBasisBreakNote(
            rows.map(({ year, file }) => ({ year, meta: file.meta })),
          ),
        );
        setData(
          rows.flatMap(({ year, file }) => {
            const match = matchBudgetNode(file.nodes, node);
            if (!match) return [budgetFundingPoint(year)];
            sources[String(year)] = { file, node: match };
            return [budgetFundingPoint(year, match)];
          }),
        );
        setSourceFiles(sources);
      })
      .catch((error: unknown) => {
        console.error(`Failed to load the ${dataset} trend:`, error);
        if (active) setFailed(`${dataset}:${node.id}`);
      });
    return () => {
      active = false;
    };
    // years is represented by yearKey so the effect does not rerun on a new array identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    dataset,
    node.id,
    node.entity?.id,
    node.entity?.acronym,
    node.tier,
    node.parentId,
    yearKey,
  ]);

  if (failed === `${dataset}:${node.id}`)
    return (
      <p role="alert" className="text-sm text-red-700">
        The trend could not be loaded.
      </p>
    );
  return (
    <>
      <SidebarStackedTrend
        key={`${dataset}-${node.id}`}
        tooltipSources={(year, keys) => {
          const row = sourceFiles[year];
          if (!row) return [];
          const metric =
            row.file.meta.measure === "approved" ||
            row.file.meta.measure === "proposed"
              ? row.file.meta.measure
              : "expenditure";
          return budgetTrendSources(row.file.nodes, row.node, metric, keys);
        }}
        allowNegative
        showLegend={false}
        data={data}
        series={FUNDING_SOURCE_TREND_SERIES}
      />
      {basisNote && <p className="mt-1 text-xs text-gray-600">{basisNote}</p>}
    </>
  );
}
