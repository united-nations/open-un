import type { ReactNode } from "react";
import { pageSourceHref } from "@/lib/pageSourceLinks";
import { PageFaq, type DataOwnerLink } from "@/components/notes/PageFaq";
import {
  ASSESSMENTS_PAGE_FOOTER,
  cebPageFooter,
  ACTIVITIES_PAGE_FOOTER,
  POOLED_FUNDS_PAGE_FOOTER,
  secretariatPageFooter,
  type FinancialTab,
  type PageFooter,
  type SecretariatFooterPage,
} from "@/lib/pageFooters";
import { getNote } from "@/lib/notes/public";
import { CebNotes } from "@/components/CebNotes";
import { PAGES, type PageId } from "../../content/pages";

function DataPageFooter({
  page,
  anchor,
  credit,
  explore,
  bullets,
  extracted = false,
  cebNotes = false,
}: {
  page: PageId;
  anchor: string;
  credit: ReactNode;
  explore: readonly DataOwnerLink[];
  bullets: readonly string[];
  extracted?: boolean;
  /** Show the notes that CEB publishes with its financial statistics. */
  cebNotes?: boolean;
}) {
  return (
    <PageFaq
      ids={PAGES[page].faq}
      methodologyHref={`/about/#${anchor}`}
      downloadRoute={PAGES[page].path}
      credit={credit}
      explore={explore}
      notes={
        <>
          <ul data-reading-notes className="list-disc space-y-1 pl-5">
            {bullets.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
          {extracted && (
            <p data-extraction-disclaimer>
              {getNote("extraction-notice").short}
            </p>
          )}
          {cebNotes && <CebNotes />}
        </>
      }
    />
  );
}

function Footer({ footer }: { footer: PageFooter }) {
  return (
    <DataPageFooter
      page={footer.page}
      anchor={footer.anchor}
      credit={footer.credit}
      explore={footer.explore.map(({ source, label }) => ({
        href: pageSourceHref(source),
        label,
      }))}
      bullets={footer.bullets}
      extracted={footer.extracted}
      cebNotes={footer.cebNotes}
    />
  );
}

export function CebMethodologyLink({ tab }: { tab: FinancialTab }) {
  return <Footer footer={cebPageFooter(tab)} />;
}

export function AssessmentsMethodologyLink() {
  return <Footer footer={ASSESSMENTS_PAGE_FOOTER} />;
}

export function SecretariatMethodologyLink({
  page,
}: {
  page: SecretariatFooterPage;
}) {
  return <Footer footer={secretariatPageFooter(page)} />;
}

export function PooledFundsMethodologyLink() {
  return <Footer footer={POOLED_FUNDS_PAGE_FOOTER} />;
}

export function ActivitiesMethodologyLink() {
  return <Footer footer={ACTIVITIES_PAGE_FOOTER} />;
}
