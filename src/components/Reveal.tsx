import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Content that opens and closes smoothly: the height animates from zero to
 * the content height, and the content fades in. Closed content stays in the
 * page (so it can animate) but is inert and hidden from assistive tools.
 */
export function Reveal({
  open,
  children,
  className,
}: {
  open: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-300 motion-safe:ease-out",
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        className,
      )}
      inert={!open}
      aria-hidden={!open || undefined}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}
