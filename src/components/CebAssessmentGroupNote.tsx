"use client";
import type { ReactNode } from "react";
import { useViewParam } from "@/hooks/useViewParam";
import { ASSESSMENT_GROUP } from "@/lib/viewParams";

/**
 * Shows the note that fits the view of the assessments chart (`?by=`). The
 * notes are rendered on the server, because their cards read the previews.
 */
export function CebAssessmentGroupNote({
  contributors,
  organizations,
}: {
  contributors: ReactNode;
  organizations: ReactNode;
}) {
  const [group] = useViewParam(ASSESSMENT_GROUP);
  return group === "organizations" ? organizations : contributors;
}
