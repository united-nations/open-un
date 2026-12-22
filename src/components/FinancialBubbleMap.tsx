"use client";

import { DotDensityMap } from "@undp/data-viz/DotDensityMap";
import { useCallback, useRef, useState } from "react";
import type { PointerEventHandler, ReactNode } from "react";
import { useMapBubbleZoom } from "@/hooks/useMapBubbleZoom";
import { MapBoundaryDisclaimer } from "@/components/MapBoundaryDisclaimer";
import { MapInteraction } from "@/components/MapInteraction";
import { useViewportMapHeight } from "@/hooks/useViewportMapHeight";
import { cn } from "@/lib/utils";

export const mapBubbleLegendClassName =
  // Below the map, so it never covers markers.
  "mt-2 w-fit rounded border border-gray-200 bg-white px-2 py-1 text-left text-xs";

export function MapBubbleLegendCircle({
  color,
  radius,
}: {
  color: string;
  radius: number;
}) {
  const center = radius + 1;
  return (
    <svg
      data-map-legend-circle=""
      aria-hidden="true"
      className="shrink-0"
      width={center * 2}
      height={center * 2}
    >
      <circle cx={center} cy={center} r={radius} fill={color} stroke={color} />
    </svg>
  );
}

interface BubblePoint {
  lat: number;
  long: number;
  radius: number;
  color: string;
}

interface FinancialBubbleMapProps<TPoint extends BubblePoint> {
  data: TPoint[];
  colors: string[];
  colorDomain: string[];
  radius: number;
  height?: number;
  ariaLabel: string;
  className?: string;
  testId?: string;
  highlightedDataPoints?: string[];
  /** Opacity of the other bubbles while some are highlighted. */
  dimmedOpacity?: number;
  tooltip?: (point: TPoint) => ReactNode;
  onSeriesMouseClick?: (point: TPoint | undefined) => void;
  onSeriesMouseOver?: (point: TPoint | undefined) => void;
  onPointerMoveCapture?: PointerEventHandler<HTMLDivElement>;
  /** What one selects on the map, for the hint below it. */
  subject: string;
  /**
   * Content over the map (bottom-right; static below it on phones), such as
   * a data point without a location. Gets the narrow-screen radius scale.
   */
  overlay?: (radiusScale: number) => ReactNode;
  /** Extra text for the map boundary disclaimer, such as the Kosovo note. */
  boundaryNote?: ReactNode;
}

/** Shared geographic presentation; callers own amounts, size references and selection. */
export function FinancialBubbleMap<TPoint extends BubblePoint>({
  height = 650,
  className,
  testId,
  onPointerMoveCapture,
  radius,
  dimmedOpacity,
  subject,
  overlay,
  boundaryNote,
  ...props
}: FinancialBubbleMapProps<TPoint>) {
  const zoomContainer = useMapBubbleZoom();
  const mapHeight = useViewportMapHeight(height);
  const [width, setWidth] = useState<number | null>(null);
  const resizeObserver = useRef<ResizeObserver | null>(null);
  const container = useCallback(
    (node: HTMLDivElement | null) => {
      zoomContainer(node);
      resizeObserver.current?.disconnect();
      resizeObserver.current = null;
      if (!node) return;
      const observer = new ResizeObserver(([entry]) =>
        setWidth(entry.contentRect.width),
      );
      observer.observe(node);
      resizeObserver.current = observer;
    },
    [zoomContainer],
  );
  // Radii are in pixels, but the land shrinks with the map. On narrow maps,
  // shrink all bubbles by the same factor (relative sizes stay) so the largest
  // ones stay inside the map.
  const radiusScale =
    width === null ? 1 : Math.min(1, Math.max(0.4, (1.3 * width) / 1024));
  return (
    <MapInteraction subject={subject}>
      <div
        ref={container}
        data-testid={testId}
        data-focus-map=""
        className={cn(
          "financial-bubble-map relative w-full bg-white",
          className,
        )}
        onPointerMoveCapture={onPointerMoveCapture}
      >
        <DotDensityMap
          {...props}
          {...(dimmedOpacity === undefined ? {} : { dimmedOpacity })}
          radius={radius * radiusScale}
          height={mapHeight}
          maxRadiusValue={1}
          mapProjection="equalEarth"
          scale={1.15}
          centerPoint={[0, 6]}
          zoomInteraction="button"
          mapBorderWidth={0.5}
          mapBorderColor="#d1d5db"
          mapNoDataColor="#f3f4f6"
          padding="0px"
          showAntarctica={false}
          isWorldMap
          showColorScale={false}
          showLabels={false}
          footNote=""
          resetSelectionOnDoubleClick={false}
          styles={{
            tooltip: {
              backgroundColor: "white",
              border: "1px solid #e2e8f0",
              borderRadius: "6px",
              padding: "8px 12px",
              boxShadow:
                "0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -2px rgba(0, 0, 0, 0.1)",
              maxWidth: "320px",
            },
          }}
        />
        <MapBoundaryDisclaimer>{boundaryNote}</MapBoundaryDisclaimer>
        {overlay && (
          <div className="absolute right-3 bottom-3 z-10 max-sm:static max-sm:m-2 max-sm:w-fit">
            {overlay(radiusScale)}
          </div>
        )}
      </div>
    </MapInteraction>
  );
}
