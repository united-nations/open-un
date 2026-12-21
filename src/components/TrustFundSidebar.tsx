"use client";
import { fundStatementLine } from "@/lib/trustFundStatement";
import { BreakdownParts, partsCount } from "@/components/BreakdownParts";
import { ExpandHint } from "@/components/ExpandHint";
import { SecretariatViewLinks } from "@/components/SecretariatViewLinks";
import { InfoHint } from "@/components/InfoHint";
import { RowDetails, RowDetailsAmount } from "@/components/RowDetails";
import Link from "next/link";
import {
  XBContributorPanel,
  ContributorSourceReferences,
} from "@/components/XBContributorPanel";
import { TrustFundFlowBreakdown } from "@/components/TrustFundFlowBreakdown";
import { SourceReferenceLinks } from "@/components/SourceReferenceLinks";
import { SourceCalculation } from "@/components/SourceCalculation";
import { UNDocumentLink } from "@/components/UNDocumentText";
import { ExpandableText } from "@/components/ExpandableText";

import { Fragment, useEffect, useId, useMemo, useState } from "react";
import { budgetNodeAggregate } from "@/lib/sources/budgetSrc";
import { partsAttrs, partsId } from "@/lib/sources/parts";
import { FinancialBreakdownRow } from "@un-eosg/ui/components/financial-breakdown-row";
import { ChevronRight } from "lucide-react";
import { FinancialDetailPanel } from "@un-eosg/ui/components/financial-detail-panel";
import {
  FinancialPanelSection,
  FinancialPanelHeading,
  FinancialPanelRankedRow,
  FinancialPanelBar,
} from "@un-eosg/ui/components/financial-panel-parts";
import { Tooltip } from "@un-eosg/ui/components/tooltip";
import { SourceReferenceList } from "@/components/SourceReferenceList";
import { SidebarControls } from "@/components/SidebarControls";
import {
  FinancingInstrumentChart,
  type FinancingInstrumentDataPoint,
} from "@/components/charts/FinancingInstrumentChart";
import { navigateToSidebar, usePanelTrailBack } from "@/hooks/useDeepLink";
import { type PanelLinkProps, usePanelLink } from "@/hooks/usePanelLink";
import { DetailDrawer, DrawerTitle } from "@/components/DetailDrawer";
import { PanelYearSelector } from "@/components/PanelYearSelector";
import { useYearFiles } from "@/hooks/useYearFiles";
import { YearNotice } from "@/components/YearNotice";
import { useGlobalYear } from "@/lib/globalYear";
import { collectBudgetHierarchySources } from "@/lib/budgetSourceCollection";
import { sourcePageUrl } from "@/lib/sourceReferences";
import {
  findTrustFundYearNode,
  trustFundReportingData,
} from "@/lib/trustFundReporting";
import { loadYearData } from "@/lib/data";
import { formatBudget } from "@un-eosg/ui/format-budget";
import type {
  BudgetData,
  BudgetMeta,
  BudgetNode,
  BudgetNodeSource,
  TrustFundContributorsData,
  TrustFundDescriptionText,
  TrustFundDestination,
  XBContributorSeries,
} from "@/types";

function FundDescriptionText({ text, links = [] }: TrustFundDescriptionText) {
  return (
    <>
      {links.map(({ start, end, href }, index) => (
        <Fragment key={start}>
          {text.slice(links[index - 1]?.end ?? 0, start)}
          <UNDocumentLink href={href}>{text.slice(start, end)}</UNDocumentLink>
        </Fragment>
      ))}
      {text.slice(links.at(-1)?.end ?? 0)}
    </>
  );
}

function fundCodes(node: BudgetNode, nodes: BudgetNode[]): Set<string> {
  if (node.tier === "detail") return new Set(node.code ? [node.code] : []);
  const ids = new Set([node.id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const item of nodes)
      if (item.parentId && ids.has(item.parentId) && !ids.has(item.id)) {
        ids.add(item.id);
        changed = true;
      }
  }
  return new Set(
    nodes
      .filter((item) => item.tier === "detail" && ids.has(item.id) && item.code)
      .map((item) => item.code!),
  );
}

type PositionMetric = NonNullable<
  BudgetNode["financialPosition"]
>["metrics"][number];

function PositionValue({
  metric,
  fundCount,
}: {
  metric: PositionMetric;
  fundCount: number;
}) {
  const amount = metric.amount ?? metric.partialAmount;
  if (amount === undefined || amount === null)
    return <span>Not available</span>;
  return (
    <Tooltip
      interactive
      width={380}
      content={
        <div className="space-y-2">
          {metric.components?.map((component) => (
            <p key={component.label} className="flex justify-between gap-4">
              <span>{component.label}</span>
              <span>{formatBudget(component.amount)}</span>
            </p>
          ))}
          <SourceCalculation
            references={metric.supportingSources}
            amount={amount}
          />
        </div>
      }
    >
      <InfoHint>
        {formatBudget(amount)}
        {metric.amount === null && (
          <span className="ml-1 text-gray-500">
            ({metric.fundsCovered} of {fundCount} funds)
          </span>
        )}
      </InfoHint>
    </Tooltip>
  );
}

function FundPosition({
  position,
}: {
  position: NonNullable<BudgetNode["financialPosition"]>;
}) {
  const positionId = useId();
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const byKey = new Map(position.metrics.map((metric) => [metric.key, metric]));
  const assetKeys = new Set([
    "cash",
    "investments",
    "contributionsReceivable",
    "otherReceivables",
    "advanceTransfers",
  ]);
  const liabilityKeys = new Set(["advanceReceipts", "conditionalLiabilities"]);
  const assets = position.metrics.filter((metric) => assetKeys.has(metric.key));
  const liabilities = position.metrics.filter((metric) =>
    liabilityKeys.has(metric.key),
  );
  const other = position.metrics.filter(
    (metric) =>
      !assetKeys.has(metric.key) &&
      !liabilityKeys.has(metric.key) &&
      !["totalAssets", "totalLiabilities", "netAssets"].includes(metric.key),
  );
  const detailRows = (metrics: PositionMetric[], id?: string) => (
    <dl id={id} className="mt-2 space-y-2 pl-4 text-gray-600">
      {metrics.map((metric) => (
        <div key={metric.key} className="flex justify-between gap-4">
          <dt>{metric.label}</dt>
          <dd className="shrink-0 tabular-nums">
            <PositionValue metric={metric} fundCount={position.fundCount} />
          </dd>
        </div>
      ))}
    </dl>
  );
  const summary = (key: string, components: PositionMetric[] = []) => {
    const metric = byKey.get(key);
    return metric ? (
      <div>
        <dl className="flex items-baseline justify-between gap-4">
          <dt>
            {components.length ? (
              <button
                type="button"
                className="inline-flex items-center gap-1 text-left"
                aria-expanded={expanded.has(key)}
                aria-controls={
                  expanded.has(key) ? `${positionId}-${key}` : undefined
                }
                onClick={() =>
                  setExpanded((current) => {
                    const next = new Set(current);
                    if (next.has(key)) next.delete(key);
                    else next.add(key);
                    return next;
                  })
                }
              >
                {metric.label}
                <ChevronRight
                  aria-hidden="true"
                  className={`size-3 ${expanded.has(key) ? "rotate-90" : ""}`}
                />
              </button>
            ) : (
              metric.label
            )}
          </dt>
          <dd className="shrink-0 tabular-nums">
            <PositionValue metric={metric} fundCount={position.fundCount} />
          </dd>
        </dl>
        {expanded.has(key) && detailRows(components, `${positionId}-${key}`)}
      </div>
    ) : null;
  };
  return (
    <section
      className="my-4 text-sm"
      data-fund-position
      aria-label="Financial position"
    >
      <FinancialPanelHeading
        subheading
        controls={
          <span className="shrink-0 text-xs text-gray-500">
            31 December {position.asOf.slice(0, 4)}
          </span>
        }
      >
        Financial position
      </FinancialPanelHeading>
      <div className="mt-3 space-y-2">
        {byKey.has("totalAssets")
          ? summary("totalAssets", assets)
          : detailRows(assets)}
        {byKey.has("totalLiabilities")
          ? summary("totalLiabilities", liabilities)
          : detailRows(liabilities)}
        {summary("netAssets")}
      </div>
      {other.length > 0 && (
        <details className="mt-2 text-gray-600">
          <summary className="w-fit cursor-pointer">Other balances</summary>
          {detailRows(other)}
        </details>
      )}
      {(position.scopeNote || position.fundCount > 1) && (
        <p className="mt-3 text-xs text-gray-500">
          {position.scopeNote?.includes("funding-segment")
            ? "Funding-segment balances before eliminations."
            : (position.scopeNote ??
              `Balances across ${position.fundCount} funds, before eliminations.`)}
        </p>
      )}
    </section>
  );
}

/**
 * A contributor row: it opens the contributor's panel; its info button
 * shows the amount and sources for this fund here.
 */
function SourcedRow({
  label,
  amount,
  maximum,
  references,
  link,
}: {
  label: string;
  amount: number;
  maximum: number;
  references: BudgetNodeSource[];
  /** The contributor's panel. */
  link: PanelLinkProps;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <FinancialBreakdownRow
      label={label}
      value={formatBudget(amount)}
      bar={
        <FinancialPanelBar
          // A negative amount has no bar; its value shows the sign.
          percent={maximum > 0 ? (Math.max(0, amount) / maximum) * 100 : 0}
          color="var(--color-un-blue)"
        />
      }
      tooltip={label}
      {...link}
      openLabel="open all its contributions"
      reserveToggle={false}
      expanded={expanded}
      onToggle={() => setExpanded(!expanded)}
      toggleKind="details"
    >
      <RowDetails>
        <RowDetailsAmount label={label} value={formatBudget(amount)} />
        <SourceReferenceLinks references={references} />
      </RowDetails>
    </FinancialBreakdownRow>
  );
}

/**
 * The fund hierarchy, as in the Programme Budget sidebar: a row opens the
 * panel of its account (amounts, position and sources there); its chevron
 * shows its parts here.
 */
function TrustFundHierarchy({
  nodes,
  childrenByParent,
  hashPrefix,
  depth = 0,
  maximum,
}: {
  nodes: BudgetNode[];
  childrenByParent: Record<string, BudgetNode[]>;
  hashPrefix: string;
  depth?: number;
  maximum?: number;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const panelLink = usePanelLink();
  const scale = maximum ?? Math.max(0, ...nodes.map((node) => node.amount));
  const anyParts = nodes.some((node) => childrenByParent[node.id]?.length);
  const anyGroupingFacts = nodes.some(
    (node) => node.detailGrouping && !childrenByParent[node.id]?.length,
  );
  const partsId = (id: string) => `trust-fund-parts-${id.replace(/\s+/g, "_")}`;
  // Parts sit in the list of BreakdownParts; the top level has its own list.
  const items = (
    <>
      {[...nodes]
        .sort((a, b) => b.amount - a.amount)
        .map((child) => {
          const descendants = childrenByParent[child.id] ?? [];
          const hasChildren = descendants.length > 0;
          const isExpanded = expanded.has(child.id);
          // A printed grouping has no panel of its own: its facts show here,
          // above its parts, or behind its info button without parts.
          const grouping = Boolean(child.detailGrouping);
          const facts = grouping && (
            <>
              <SourceReferenceLinks
                references={child.supportingSources ?? []}
              />
              {child.financialPosition && (
                <FundPosition position={child.financialPosition} />
              )}
            </>
          );
          const toggle = () =>
            setExpanded((current) => {
              const next = new Set(current);
              if (next.has(child.id)) next.delete(child.id);
              else next.add(child.id);
              return next;
            });
          return (
            <FinancialBreakdownRow
              key={child.id}
              label={
                child.code ? `${child.code} · ${child.label}` : child.label
              }
              value={formatBudget(child.amount)}
              depth={depth}
              bar={
                <FinancialPanelBar
                  percent={
                    scale > 0
                      ? Math.max(0, Math.min(100, (child.amount / scale) * 100))
                      : 0
                  }
                  color="var(--color-un-blue)"
                />
              }
              tooltip={child.label}
              // A printed grouping has no panel of its own.
              {...(child.detailGrouping
                ? { href: null }
                : panelLink({
                    hash: hashPrefix,
                    value: child.id,
                    step: "down",
                  }))}
              openLabel="open its amounts and sources"
              reserveToggle={depth > 0 || anyParts}
              reserveDetails={anyGroupingFacts}
              {...(hasChildren
                ? {
                    expanded: isExpanded,
                    controls: partsId(child.id),
                    onToggle: toggle,
                  }
                : grouping && {
                    expanded: isExpanded,
                    controls: partsId(child.id),
                    onToggle: toggle,
                    toggleKind: "details" as const,
                  })}
            >
              {isExpanded && !hasChildren && grouping && (
                <div id={partsId(child.id)}>
                  <RowDetails depth={depth}>
                    <RowDetailsAmount
                      label={child.sourceMeasure}
                      value={formatBudget(child.amount)}
                    />
                    {facts}
                  </RowDetails>
                </div>
              )}
              {isExpanded && hasChildren && (
                <BreakdownParts
                  id={partsId(child.id)}
                  depth={depth}
                  label={
                    <>
                      {partsCount(descendants.length, "part", "parts")}
                      {facts}
                    </>
                  }
                >
                  <TrustFundHierarchy
                    nodes={descendants}
                    childrenByParent={childrenByParent}
                    hashPrefix={hashPrefix}
                    depth={depth + 1}
                    maximum={scale}
                  />
                </BreakdownParts>
              )}
            </FinancialBreakdownRow>
          );
        })}
    </>
  );
  return depth === 0 ? <ul className="space-y-1">{items}</ul> : items;
}

export function TrustFundSidebar({
  id,
  node: pageNode,
  meta,
  unavailable,
  years,
  childrenByParent,
  hashPrefix,
  onClose,
}: {
  /** The node id from the panel hash. */
  id: string;
  /** The node in the page data of the global year; null without it. */
  node: BudgetNode | null;
  /** Meta of the page data; null while it loads or without data for the year. */
  meta: BudgetMeta | null;
  /** A YearNotice when the page has no data for the year. */
  unavailable?: React.ReactNode;
  /** File years of budget-trust-funds. */
  years: number[];
  childrenByParent: Record<string, BudgetNode[]>;
  hashPrefix: string;
  onClose: () => void;
}) {
  const year = useGlobalYear();
  const loaded = useYearFiles<BudgetData>("budget-trust-funds", years);
  const files = useMemo(
    () =>
      loaded.files?.map(({ key, data }) => ({
        key,
        data: trustFundReportingData(data),
      })) ?? null,
    [loaded.files],
  );
  // The node in any year identifies the fund across years (by id or code).
  const reference =
    pageNode ??
    files?.flatMap(({ data }) => data.nodes).find((item) => item.id === id) ??
    null;
  const history = useMemo(
    () =>
      reference && files
        ? files.map(({ key, data }) => {
            const matched = findTrustFundYearNode(data.nodes, reference);
            const childNodes: Record<string, BudgetNode[]> = {};
            for (const item of data.nodes)
              if (item.parentId) (childNodes[item.parentId] ??= []).push(item);
            return {
              year: key,
              matched,
              sources: matched
                ? matched.chartAsAggregate
                  ? (matched.supportingSources ?? [])
                  : collectBudgetHierarchySources(matched, childNodes)
                : [],
            };
          })
        : null,
    [files, reference],
  );
  const itemYears =
    files && !reference
      ? []
      : history?.filter((row) => row.matched).map((row) => row.year);
  const yearControl = <PanelYearSelector years={itemYears ?? years} />;
  const controls = (
    <>
      {yearControl}
      <SidebarControls
        shareHash={`${hashPrefix}=${encodeURIComponent(id)}`}
        onClose={onClose}
        closeLabel="Close fund details"
      />
    </>
  );
  if (pageNode && meta && !unavailable)
    return (
      <TrustFundDetails
        node={pageNode}
        year={year}
        childrenByParent={childrenByParent}
        hashPrefix={hashPrefix}
        trend={
          loaded.error
            ? { error: loaded.error }
            : history
              ? {
                  points: history.map((row) => ({
                    year: String(row.year),
                    ...(row.matched ? { expenses: row.matched.amount } : {}),
                  })),
                  sources: Object.fromEntries(
                    history.map((row) => [String(row.year), row.sources]),
                  ),
                }
              : null
        }
        controls={controls}
        onClose={onClose}
      />
    );
  const waitingForPage = !unavailable && !meta;
  return (
    <DetailDrawer
      titleId="trust-fund-title"
      onClose={onClose}
      className="sm:w-[32rem]"
    >
      <FinancialDetailPanel
        title={<DrawerTitle>{reference?.label ?? id}</DrawerTitle>}
        titleId="trust-fund-title"
        controls={controls}
        busy={waitingForPage || (!unavailable && !itemYears)}
        notice={
          unavailable
            ? undefined
            : loaded.error
              ? { tone: "error", description: loaded.error }
              : waitingForPage || !itemYears
                ? { tone: "empty", description: "Loading fund details…" }
                : itemYears.length === 0
                  ? {
                      tone: "empty",
                      description:
                        "No fund data is published for this item in any year.",
                    }
                  : undefined
        }
        className="bg-white sm:w-full"
      >
        {unavailable}
        {!unavailable &&
          !loaded.error &&
          !waitingForPage &&
          itemYears &&
          itemYears.length > 0 && (
            <YearNotice
              year={year}
              years={itemYears}
              what={`Fund data for ${reference?.label ?? id}`}
            />
          )}
      </FinancialDetailPanel>
    </DetailDrawer>
  );
}

function TrustFundDetails({
  node,
  year,
  childrenByParent,
  hashPrefix,
  trend: trendState,
  controls,
  onClose,
}: {
  node: BudgetNode;
  year: number;
  childrenByParent: Record<string, BudgetNode[]>;
  hashPrefix: string;
  /** Expenditure of this fund in every year; null while it loads. */
  trend:
    | {
        points: FinancingInstrumentDataPoint[];
        sources: Record<string, BudgetNodeSource[]>;
      }
    | { error: string }
    | null;
  controls: React.ReactNode;
  onClose: () => void;
}) {
  const isSeparate = node.sourceGroup === "separate_entities";
  const showFinancialPosition =
    node.xbEntity !== "UNEP" && !node.id.startsWith("xb:UNEP:");
  const [showAllContributors, setShowAllContributors] = useState(false);
  const trend = trendState && "points" in trendState ? trendState.points : null;
  const trendSources =
    trendState && "sources" in trendState ? trendState.sources : {};
  const trendError =
    trendState && "error" in trendState ? trendState.error : null;
  const trendIncomplete =
    trend?.some((point) => !("expenses" in point)) ?? false;
  const [contributorsData, setContributors] =
    useState<TrustFundContributorsData | null>(null);
  const contributors =
    contributorsData?.meta.year === year ? contributorsData : null;
  const [xbContributorSeries, setXbContributorSeries] =
    useState<XBContributorSeries | null>(null);
  // The year whose contributor file failed to load.
  const [contributorsErrorYear, setContributorsError] = useState<number | null>(
    null,
  );
  const contributorsError = contributorsErrorYear === year;
  const contributorsEnabled = node.contributorsAvailable !== false;
  const nodes = Object.values(childrenByParent).flat();
  const codes = fundCodes(node, nodes);
  useEffect(() => {
    let active = true;
    if (contributorsEnabled)
      loadYearData<TrustFundContributorsData>("trust-fund-contributors", year)
        .then((data) => {
          if (active) setContributors(data);
        })
        .catch(() => {
          if (active) setContributorsError(year);
        });
    return () => {
      active = false;
    };
  }, [node.id, contributorsEnabled, year]);
  const includesFund = (fund: TrustFundDestination) =>
    fund.fund_code !== null && codes.has(fund.fund_code);
  const donorRows =
    contributors?.contributors
      .map((donor) => ({
        name: donor.name,
        references: donor.destinations
          .filter(includesFund)
          .flatMap((destination) => destination.supportingSources ?? []),
        amount: donor.destinations
          .filter(includesFund)
          .reduce((sum, item) => sum + item.amount_usd, 0),
      }))
      .filter((donor) => donor.amount !== 0)
      .sort((a, b) => b.amount - a.amount) ?? [];
  const expenseReferences =
    node.tier === "detail" || node.sourceGroup === "separate_entities"
      ? (node.supportingSources ?? [])
      : collectBudgetHierarchySources(node, childrenByParent);
  const expenseOperands = expenseReferences.filter((source) => source.operand);
  const contributionReferences =
    contributors?.contributors.flatMap((contributor) =>
      contributor.destinations
        .filter(includesFund)
        .flatMap((destination) => destination.supportingSources ?? []),
    ) ?? [];
  const maximum = Math.max(0, ...donorRows.map((donor) => donor.amount));
  const statementLine = contributors
    ? fundStatementLine(contributors, codes)
    : null;
  const trailBack = usePanelTrailBack();
  const panelLink = usePanelLink();
  let backNode = nodes.find((item) => item.id === node.parentId);
  while (backNode?.detailGrouping)
    backNode = nodes.find((item) => item.id === backNode?.parentId);
  const children = [...(childrenByParent[node.id] ?? [])].sort(
    (a, b) => b.amount - a.amount,
  );
  return (
    <DetailDrawer
      titleId="trust-fund-title"
      onClose={onClose}
      className="sm:w-[32rem]"
    >
      <FinancialDetailPanel
        title={<DrawerTitle>{node.label}</DrawerTitle>}
        titleId="trust-fund-title"
        subtitle={
          node.code && (node.entity?.acronym ?? node.code) !== node.label
            ? (node.entity?.acronym ?? node.code)
            : undefined
        }
        controls={controls}
        metadata={
          node.description ? (
            <ExpandableText
              key={`${node.id}:${node.description}`}
              className="text-sm leading-relaxed"
            >
              <div className="space-y-3" data-fund-description>
                {node.fundAccountType === "mptf" && (
                  <p className="text-xs text-gray-500">
                    Schedule 8.1 portfolio scope
                  </p>
                )}
                {node.descriptionBlocks?.length ? (
                  node.descriptionBlocks.map((block, index) =>
                    block.type === "paragraph" ? (
                      <p key={index}>
                        <FundDescriptionText
                          text={block.text}
                          links={block.links}
                        />{" "}
                      </p>
                    ) : (
                      <ol
                        key={index}
                        className="space-y-2 pl-2"
                        aria-label="Fund description items"
                      >
                        {block.items.map((item) => (
                          <li key={item.label} className="flex gap-2">
                            <span className="shrink-0">({item.label}) </span>
                            <span>
                              <FundDescriptionText
                                text={item.text}
                                links={item.links}
                              />{" "}
                            </span>
                          </li>
                        ))}
                      </ol>
                    ),
                  )
                ) : (
                  <p>{node.description}</p>
                )}
              </div>
            </ExpandableText>
          ) : undefined
        }
        total={{
          label: isSeparate
            ? "Expenditure"
            : (node.sourceMeasure ?? "Total expenditure"),
          value: (
            <Tooltip
              interactive
              width={380}
              content={
                <SourceCalculation
                  amount={node.amount}
                  references={
                    expenseOperands.length &&
                    expenseOperands.reduce(
                      (sum, source) => sum + (source.operand?.amount ?? 0),
                      0,
                    ) === node.amount
                      ? expenseOperands
                      : expenseReferences.length
                        ? expenseReferences
                        : node.source
                          ? [node.source]
                          : []
                  }
                />
              }
            >
              <InfoHint
                {...partsAttrs(
                  partsId("budget-node", "trust-funds", node.id, node.amount),
                  () =>
                    budgetNodeAggregate(
                      node,
                      "expenditure",
                      childrenByParent[node.id],
                    ),
                )}
              >
                {formatBudget(node.amount)}
              </InfoHint>
            </Tooltip>
          ),
        }}
        className="bg-white sm:w-full"
      >
        <>
          {/* A step down from the parent has the back link of the panel
            header; a deep link to the child gets this link up instead. */}
          {node.sourceGroup === "separate_entities" &&
            backNode?.tier === "budget_unit" &&
            !trailBack && (
              <button
                type="button"
                className="mb-3 text-sm text-un-blue underline"
                onClick={() =>
                  navigateToSidebar(hashPrefix, backNode!.id, "up")
                }
              >
                Back to {backNode.label}
              </button>
            )}
          {isSeparate ? (
            <p className="mb-3 text-sm text-gray-500">
              {node.chartAsAggregate
                ? node.xbEntity === "ITC"
                  ? "Gross extrabudgetary programme delivery."
                  : "Excluding regular-budget expenditure."
                : node.sourceMeasure}
            </p>
          ) : (
            node.note && <p className="mb-3 text-sm">{node.note}</p>
          )}
          {showFinancialPosition && node.financialPosition && (
            <FundPosition position={node.financialPosition} />
          )}
          <FinancialPanelSection heading="Expenditure history">
            {trendError ? (
              <p role="alert" className="text-sm text-red-700">
                {trendError}
              </p>
            ) : trend === null ? (
              <p role="status" className="text-sm text-gray-500">
                Loading trend…
              </p>
            ) : (
              <FinancingInstrumentChart
                yearSelect
                tooltipSources={(year, visibleKeys) =>
                  visibleKeys.includes("expenses")
                    ? (trendSources[year] ?? [])
                    : []
                }
                compact
                showLegend={false}
                allowNegative
                accessibleTableLabel="Fund expenditure history"
                data={trend}
                series={[
                  {
                    key: "expenses",
                    label: "Expenditure",
                    color: "var(--color-un-blue)",
                  },
                ]}
              />
            )}
            {trendIncomplete && (
              <p className="mt-2 text-sm text-gray-500">
                Unavailable years appear as gaps.
              </p>
            )}
          </FinancialPanelSection>
          {children.length > 0 && (
            <FinancialPanelSection heading={node.detailLabel ?? "Funds"}>
              {node.expenseReconciliation && (
                <p className="mb-3 text-sm text-gray-500">
                  Detail amounts are before eliminations and may exceed the
                  entity total.
                </p>
              )}
              {isSeparate && (
                <ExpandHint open="its amounts and sources" parts="its parts" />
              )}
              {isSeparate ? (
                <TrustFundHierarchy
                  nodes={children}
                  childrenByParent={childrenByParent}
                  hashPrefix={hashPrefix}
                />
              ) : (
                <div className="space-y-3">
                  {children.map((child) => (
                    <FinancialPanelRankedRow
                      key={child.id}
                      label={child.entity?.acronym ?? child.code ?? child.label}
                      title={child.label}
                      value={formatBudget(child.amount)}
                      {...panelLink({
                        hash: hashPrefix,
                        value: child.id,
                        step: "down",
                      })}
                    >
                      <FinancialPanelBar
                        percent={
                          children[0].amount > 0
                            ? (Math.max(0, child.amount) / children[0].amount) *
                              100
                            : 0
                        }
                        color="var(--color-un-blue)"
                      />
                    </FinancialPanelRankedRow>
                  ))}
                </div>
              )}
            </FinancialPanelSection>
          )}
          {contributorsEnabled && (
            <TrustFundFlowBreakdown
              flows={(contributors?.contributors ?? []).flatMap((item) =>
                item.destinations
                  .filter(includesFund)
                  .flatMap((fund) => fund.flows ?? []),
              )}
            />
          )}
          {year === 2020 && node.code === "HDM" && (
            <Link
              href="/about/#secretariat-trust-funds"
              className="text-sm text-un-blue underline underline-offset-2"
            >
              2020 transfer schedule and statement reconciliation
            </Link>
          )}
          {node.xbEntity !== "UNEP" && (
            <FinancialPanelSection heading="By contributor">
              {node.contributorCoverageNote && (
                <p className="mb-3 text-sm text-gray-500">
                  {node.contributorCoverageNote}
                </p>
              )}
              {node.sourceGroup === "separate_entities" ? (
                <XBContributorPanel
                  key={`${node.id}:${year}`}
                  compact
                  entity={node.xbEntity ?? node.code ?? ""}
                  year={year}
                  scope={node.contributorScope ?? "entity"}
                  onSourceSeriesChange={setXbContributorSeries}
                />
              ) : !contributorsEnabled ? (
                <p className="text-sm text-gray-500">
                  Contributor data is unavailable for this reporting scope.
                </p>
              ) : (
                <>
                  <ExpandHint
                    open="all its contributions"
                    info="its sources for this fund"
                  />
                  <ul className="space-y-1">
                    {(showAllContributors
                      ? donorRows
                      : donorRows.slice(0, 10)
                    ).map((donor) => (
                      <SourcedRow
                        key={donor.name}
                        label={donor.name}
                        amount={donor.amount}
                        maximum={maximum}
                        references={donor.references}
                        link={panelLink({
                          drawer: "trustFundContributor",
                          value: donor.name,
                          year,
                        })}
                      />
                    ))}
                  </ul>
                  {donorRows.length > 10 && (
                    <button
                      type="button"
                      aria-expanded={showAllContributors}
                      onClick={() => setShowAllContributors((value) => !value)}
                      className="mt-2 text-xs text-gray-600 underline hover:text-gray-900"
                    >
                      {showAllContributors
                        ? "Show fewer contributors"
                        : `Show all ${donorRows.length} contributors`}
                    </button>
                  )}
                  {!contributors && (
                    <p role="status" className="text-sm text-gray-500">
                      {contributorsError
                        ? "Contributor data is unavailable for this year."
                        : "Loading contributors…"}
                    </p>
                  )}
                  {contributors && donorRows.length === 0 && (
                    <p className="text-sm text-gray-500">
                      No named contributor amounts are available for this fund
                      in this year.
                    </p>
                  )}
                  {statementLine && (
                    <p className="mt-3 text-sm text-gray-600">
                      The statement reports{" "}
                      {formatBudget(statementLine.statement)} of contributions
                      and transfers for this fund.
                      {Math.abs(statementLine.difference) >= 1 &&
                        ` The contributor rows add up to ${formatBudget(statementLine.rows)}. The source data does not itemize the difference of ${formatBudget(statementLine.difference)} for this fund.`}
                    </p>
                  )}
                  <p className="mt-3 text-sm text-gray-500">
                    Reported contributions and transfers; coverage may be
                    incomplete.
                  </p>
                </>
              )}
            </FinancialPanelSection>
          )}
          {node.expenseReconciliation && (
            <details className="group/accounting mt-4">
              <summary className="flex w-fit cursor-pointer list-none items-center gap-1 [&::-webkit-details-marker]:hidden">
                <FinancialPanelHeading subheading>
                  Accounting details
                </FinancialPanelHeading>
                <ChevronRight
                  aria-hidden="true"
                  className="size-3 group-open/accounting:rotate-90"
                />
              </summary>
              <div className="mt-3">
                <p className="mb-3 text-sm text-gray-500">
                  Eliminations reconcile the reported detail to the entity
                  total.
                </p>
                <dl className="space-y-2 text-sm">
                  {[
                    [
                      "Gross account / segment expenses",
                      node.expenseReconciliation.detailTotal,
                    ],
                    ["Eliminations", node.expenseReconciliation.eliminations],
                    [
                      "Entity expenditure excluding regular budget",
                      node.expenseReconciliation.entityTotal,
                    ],
                  ].map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-4">
                      <dt>{label}</dt>
                      <dd className="tabular-nums">
                        {formatBudget(Number(value))}
                      </dd>
                    </div>
                  ))}
                </dl>
                <SourceReferenceLinks
                  references={node.expenseReconciliation.supportingSources}
                />
              </div>
            </details>
          )}
          <details className="group/sources mt-4" data-expenditure-sources>
            <summary className="flex w-fit cursor-pointer list-none items-center gap-1 [&::-webkit-details-marker]:hidden">
              <FinancialPanelHeading subheading>
                Source references
              </FinancialPanelHeading>
              <ChevronRight
                aria-hidden="true"
                className="size-3 group-open/sources:rotate-90"
              />
            </summary>
            <div className="mt-3 space-y-3 text-sm">
              {node.scheduleGroup && (
                <div>
                  <p>Schedule group: {node.scheduleGroup.label}</p>
                  <SourceReferenceList
                    references={[node.scheduleGroup.source]}
                  />
                </div>
              )}
              {!!node.descriptionSources?.length && (
                <>
                  <FinancialPanelHeading subheading>
                    Fund description
                  </FinancialPanelHeading>
                  <SourceReferenceList references={node.descriptionSources} />
                </>
              )}
              {isSeparate && node.sourceMeasure && <p>{node.sourceMeasure}.</p>}
              {isSeparate && (
                <FinancialPanelHeading subheading>
                  Expenditure sources
                </FinancialPanelHeading>
              )}
              <SourceReferenceList
                references={
                  expenseReferences.length
                    ? expenseReferences
                    : node.source
                      ? [node.source]
                      : []
                }
              />
              {showFinancialPosition && node.financialPosition && (
                <SourceReferenceList
                  references={node.financialPosition.metrics.flatMap(
                    (metric) => metric.supportingSources,
                  )}
                />
              )}
              {contributors && (
                <>
                  <SourceReferenceList
                    references={
                      contributionReferences.length
                        ? contributionReferences
                        : [
                            {
                              ...contributors.meta.source,
                              rowLabel: "Contributions and transfers",
                              columnHeader: String(year),
                            },
                          ]
                    }
                  />
                  <p>
                    {contributors.meta.method_note}{" "}
                    {contributors.meta.mapping_note}
                  </p>
                </>
              )}
              {isSeparate &&
                xbContributorSeries &&
                xbContributorSeries.entity === node.xbEntity &&
                xbContributorSeries.year === year && (
                  <div>
                    <FinancialPanelHeading subheading>
                      Contributor sources
                    </FinancialPanelHeading>
                    <ContributorSourceReferences
                      series={xbContributorSeries}
                      collapsible={false}
                    />
                  </div>
                )}
            </div>
          </details>
          {!!node.referenceSources?.length && (
            <div data-additional-resources>
              <FinancialPanelSection heading="Additional resources">
                <ul className="space-y-3 text-sm">
                  {node.referenceSources.map((source) => (
                    <li key={source.url}>
                      <a
                        className="text-un-blue underline"
                        href={
                          source.pdfPage
                            ? sourcePageUrl(source.url, source.pdfPage)
                            : source.url
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {source.symbol}
                        {source.pdfPage ? ` · PDF p. ${source.pdfPage}` : ""}
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </FinancialPanelSection>
            </div>
          )}
          {node.kind === "entity" && node.code && (
            <SecretariatViewLinks
              from={{ page: "trust-funds", code: node.code }}
              year={year}
            />
          )}
        </>
      </FinancialDetailPanel>
    </DetailDrawer>
  );
}
