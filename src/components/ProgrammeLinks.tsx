"use client";

import { ArrowUpRight } from "lucide-react";
import { ExternalLink } from "@un-eosg/ui/components/external-link";
import { useEffect, useState } from "react";
import { loadStaticData } from "@/lib/data";
import {
  mandateScopeLabel,
  PROGRAMME_LINKS_FILE,
  type ProgrammeLinkCount,
  type ProgrammeLinkRow,
  type ProgrammeLinksFile,
} from "@/lib/programmeLinks";

/**
 * Mandates and results of one section, budget unit or subprogramme, from
 * the proposed programme budget 2027 (src/lib/programmeLinks.ts). The links
 * have no year: the panel shows them in every year and stage.
 */

let file: Promise<ProgrammeLinksFile> | null = null;
function programmeLinks() {
  file ??= loadStaticData<ProgrammeLinksFile>(PROGRAMME_LINKS_FILE).catch(
    (reason: unknown) => {
      file = null;
      throw reason;
    },
  );
  return file;
}

function CountLink({ item }: { item: ProgrammeLinkCount }) {
  const count = item.count.toLocaleString("en-US");
  if (item.count === 0)
    return <span className="font-semibold text-gray-900">0</span>;
  return (
    <ExternalLink
      href={item.href}
      className="group inline-flex items-center gap-0.5 font-semibold text-un-blue-text underline decoration-un-blue/40 underline-offset-2 hover:decoration-un-blue"
    >
      {count}
      <ArrowUpRight
        aria-hidden
        className="size-3.5 shrink-0 text-gray-400 group-hover:text-un-blue-dark"
      />
    </ExternalLink>
  );
}

function Fact({
  label,
  title,
  host,
  children,
}: {
  label: string;
  title: string;
  host: string;
  children: React.ReactNode;
}) {
  return (
    <div title={title}>
      <div className="text-xs text-gray-500">{label}</div>
      <div className="mt-0.5 text-sm">{children}</div>
      <div className="mt-0.5 text-xs text-gray-500">{host}</div>
    </div>
  );
}

function ProgrammeLinksBlock({ row }: { row: ProgrammeLinkRow }) {
  // A mandate count of 0 is not shown: not all entities list their mandates
  // in the programme budget, the source of mandates.un.org, so 0 does not
  // mean that there are no mandates.
  const mandates = row.mandates.filter((scope) => scope.count > 0);
  const several = row.mandates.length > 1;
  return (
    <div>
      <div className="grid grid-cols-2 gap-4">
        {mandates.length > 0 ? (
          <Fact
            label="Mandates"
            title="Documents cited for this part of the proposed programme budget 2027 (Mandate Registry)"
            host="mandates.un.org"
          >
            {several ? (
              <ul className="space-y-0.5">
                {mandates.map((scope) => (
                  <li key={scope.href}>
                    <span className="text-xs text-gray-600">
                      {mandateScopeLabel(scope.label)}:
                    </span>{" "}
                    <CountLink item={scope} />
                  </li>
                ))}
              </ul>
            ) : (
              <CountLink item={mandates[0]} />
            )}
          </Fact>
        ) : null}
        <Fact
          label="Results"
          title="Results in the proposed programme budget 2027 (UN Results)"
          host="results.un.org"
        >
          <CountLink item={row.results} />
        </Fact>
      </div>
    </div>
  );
}

/**
 * The block for the row that `find` picks from the links file; nothing
 * while the file loads or when `find` returns null.
 */
export function ProgrammeLinks({
  find,
}: {
  find: (links: ProgrammeLinksFile) => ProgrammeLinkRow | null;
}) {
  const [loaded, setLoaded] = useState<ProgrammeLinksFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    programmeLinks()
      .then((links) => {
        if (active) setLoaded(links);
      })
      .catch((reason: unknown) => {
        if (active)
          setError(
            reason instanceof Error
              ? reason.message
              : "The mandates and results could not be loaded.",
          );
      });
    return () => {
      active = false;
    };
  }, []);
  if (error)
    return (
      <p role="alert" className="text-sm text-red-700">
        {error}
      </p>
    );
  if (!loaded) return null;
  const row = find(loaded);
  if (!row) return null;
  return <ProgrammeLinksBlock row={row} />;
}
