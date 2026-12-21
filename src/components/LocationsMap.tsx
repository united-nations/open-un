"use client";
import { ChartYearSelector } from "@/components/ChartYearSelector";

import { useEffect, useRef, useState } from "react";
import { useNarrowDefault } from "@/hooks/useNarrowDefault";
import { BinaryToggle } from "@un-eosg/ui/components/binary-toggle";
import { CountryMap } from "@/components/CountryMap";
import { LocationStaffMap } from "@/components/LocationStaffMap";
import {
  LocationViewControl,
  type LocationView,
} from "@/components/LocationViewControl";
import { clearSidebarHash } from "@/hooks/useDeepLink";
import { loadStaticData } from "@/lib/data";
import { SHOW_STAFF } from "@/lib/featureFlags";
import type { Entity } from "@/types";

const emptyMetadata: Entity[] = [];

export function LocationsMap() {
  const [measure, setMeasure] = useState<"expenditure" | "staff">(
    "expenditure",
  );
  const [metadata, setMetadata] = useState<Entity[] | null>(null);
  const [expenditureOrg, setExpenditureOrg] = useState("all");
  const [staffOrg, setStaffOrg] = useState("all");
  const [view, setView] = useState<LocationView>("map");
  useNarrowDefault(() => setView("list"));
  const [expenditureRegions, setExpenditureRegions] = useState<string[]>([]);
  const [staffRegions, setStaffRegions] = useState<string[]>([]);
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    loadStaticData<Entity[]>("entities.json").then(
      (entities) => {
        if (active) setMetadata(entities);
      },
      () => {
        if (active) setMetadata(emptyMetadata);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const restoreMeasure = () => {
      const hash = window.location.hash;
      if (SHOW_STAFF && /^#personnel=duty(?:%7c|\|)/i.test(hash))
        setMeasure("staff");
      if (hash.startsWith("#country=")) setMeasure("expenditure");
    };
    const frame = requestAnimationFrame(restoreMeasure);
    window.addEventListener("hashchange", restoreMeasure);
    window.addEventListener("popstate", restoreMeasure);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", restoreMeasure);
      window.removeEventListener("popstate", restoreMeasure);
    };
  }, []);

  // Staff data is extended-variant only: no Expenditure/Staff switch on public.
  const controls = (
    <>
      <LocationViewControl view={view} onViewChange={setView} />
      {SHOW_STAFF && (
        <div data-location-measure>
          <BinaryToggle
            label="Location measure"
            variant="segmented"
            options={[
              { value: "expenditure", label: "Expenditure" },
              { value: "staff", label: "Staff" },
            ]}
            value={measure}
            onValueChange={(value) => {
              const next = value === "staff" ? "staff" : "expenditure";
              if (next === measure) return;
              const hash = window.location.hash;
              if (
                hash.startsWith("#personnel=") ||
                hash.startsWith("#country=")
              )
                clearSidebarHash();
              window.dispatchEvent(new HashChangeEvent("hashchange"));
              setMeasure(next);
              requestAnimationFrame(() => {
                container.current
                  ?.querySelector<HTMLInputElement>(
                    ":scope > div:not([hidden]) [data-location-measure] input:checked",
                  )
                  ?.focus({ preventScroll: true });
              });
            }}
          />
        </div>
      )}
      <ChartYearSelector />
    </>
  );

  return (
    <div ref={container}>
      <div hidden={measure !== "expenditure"}>
        <CountryMap
          active={measure === "expenditure"}
          controls={controls}
          view={view}
          regions={expenditureRegions}
          setRegions={setExpenditureRegions}
          entityMetadata={metadata ?? emptyMetadata}
          entityFilter={expenditureOrg}
          setEntityFilter={setExpenditureOrg}
        />
      </div>
      {SHOW_STAFF && (
        <div hidden={measure !== "staff"}>
          <LocationStaffMap
            active={measure === "staff"}
            controls={controls}
            view={view}
            regions={staffRegions}
            onRegionsChange={setStaffRegions}
            metadata={metadata}
            organization={staffOrg}
            onOrganizationChange={setStaffOrg}
          />
        </div>
      )}
    </div>
  );
}
