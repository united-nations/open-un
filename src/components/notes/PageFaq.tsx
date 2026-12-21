import type { ReactNode } from "react";
import { SectionHeading } from "@/components/ContentHeading";
import { PageBody } from "@/components/PageBody";
import { FaqItem } from "@/components/notes/FaqItem";
import {
  ExternalCta,
  MethodologyCta,
  QuestionsCta,
} from "@/components/notes/MoreAboutLinks";
import { isNoteEnabled } from "@/lib/featureFlags";
import { isRouteEnabled } from "@/lib/navigation";
import type { PublicFaqId } from "@/lib/noteIds";
import { getFaq } from "@/lib/notes/public";
import { DataDownloads } from "@/components/notes/DataDownloads";

export { ABOUT_QUESTIONS_HREF } from "@/components/notes/MoreAboutLinks";

export interface DataOwnerLink {
  href: string;
  label: string;
}

/**
 * The end of every data page: "About the data" (who publishes the data, the
 * reading notes and the disclaimer, then buttons to the data owners' sites,
 * to the data download and to the methodology), and the questions about the page.
 */
export function PageFaq({
  ids,
  credit,
  explore,
  notes,
  methodologyHref,
  downloadRoute,
}: {
  ids: readonly PublicFaqId[];
  /** One sentence: who publishes the data. */
  credit: ReactNode;
  /** The data owners' sites, each a call to action. */
  explore: readonly DataOwnerLink[];
  /** Reading notes and the disclaimer. */
  notes: ReactNode;
  methodologyHref: string;
  /** The page's route, for its data download (if it has one). */
  downloadRoute?: string;
}) {
  // Gated questions (e.g. staff) are absent where their feature is off.
  const shown = ids.filter(isNoteEnabled);
  const showQuestions = shown.length > 0;
  return (
    <>
      <PageBody
        className="pt-0"
        aria-labelledby="about-the-data"
        data-page-references
      >
        <SectionHeading id="about-the-data">About the data</SectionHeading>
        <div className="mt-3 max-w-3xl space-y-3 text-sm leading-relaxed text-gray-600">
          <p>{credit}</p>
          {notes}
          <p className="flex flex-wrap gap-3 pt-2">
            {explore.map((item) => (
              <ExternalCta key={item.href} href={item.href}>
                {item.label}
              </ExternalCta>
            ))}
            {downloadRoute && (
              <DataDownloads route={downloadRoute} sources={explore} />
            )}
            <MethodologyCta href={methodologyHref} />
          </p>
        </div>
      </PageBody>
      {showQuestions && (
        <PageBody
          className="pt-0"
          aria-labelledby="page-faq-heading"
          data-page-faq
        >
          <SectionHeading id="page-faq-heading">
            Questions about this page
          </SectionHeading>
          <div className="mt-3 max-w-3xl border-t border-gray-200">
            {shown.map((id) => (
              <FaqItem key={id} faq={getFaq(id)} />
            ))}
          </div>
          {isRouteEnabled("/about/faq") && (
            <p className="mt-6">
              <QuestionsCta />
            </p>
          )}
        </PageBody>
      )}
    </>
  );
}
