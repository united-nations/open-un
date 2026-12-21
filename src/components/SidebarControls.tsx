"use client";

import { ArrowLeft, Check, Share2, X } from "lucide-react";
import { useState } from "react";
import {
  DetailPanelControls,
  type DetailPanelAction,
} from "@un-eosg/ui/components/detail-panel-controls";
import { useRouter } from "next/navigation";
import { backToPreviousPanel, usePanelTrailBack } from "@/hooks/useDeepLink";
import {
  STAGE_PARAM,
  currentRoute,
  stageInSearch,
  yearOfPage,
} from "@/lib/globalYear";
import { pageYears } from "@/lib/pageYears";
import { YEAR_PARAM } from "@/lib/yearParam";

interface SidebarControlsProps {
  onClose: () => void;
  closeLabel: string;
  shareHash?: string;
}

export function SidebarControls({
  onClose,
  closeLabel,
  shareHash,
}: SidebarControlsProps) {
  const [copied, setCopied] = useState(false);
  const share = useShareAction(shareHash, copied, setCopied);
  const close = action(closeLabel, onClose, <X className="size-4" />);
  const back = usePanelTrailBack();
  const router = useRouter();

  return (
    // `contents`: the back link and the buttons are items of the panel's
    // controls row, so the back link can take its start (see globals.css).
    <div className="contents">
      {back && (
        // Back to the previous panel: at the start of the header, as in a
        // browser, and named by its destination, so it needs no tooltip.
        <button
          type="button"
          data-panel-back=""
          onClick={() =>
            backToPreviousPanel((href) => router.push(href, { scroll: false }))
          }
          aria-label={back.title ? `Back to ${back.title}` : "Back"}
          title={back.title ? `Back to ${back.title}` : "Back"}
          className="group/back order-first -ms-1 me-auto flex min-h-11 max-w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-sm px-1 text-sm text-un-blue focus-visible:ring-2 focus-visible:ring-un-blue/50 focus-visible:outline-none sm:min-h-8"
        >
          <ArrowLeft className="size-4 shrink-0" aria-hidden />
          <span className="truncate group-hover/back:underline">
            {back.title || "Back"}
          </span>
        </button>
      )}
      <div className="relative flex shrink-0 items-center gap-2">
        <DetailPanelControls
          share={share}
          resize={{
            expandLabel: "Expand to full width",
            collapseLabel: "Restore sidebar width",
          }}
          close={close}
        />
        {copied && (
          <span
            role="status"
            className="absolute end-0 top-full mt-2 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm whitespace-nowrap text-slate-800 shadow-lg"
          >
            Link copied!
          </span>
        )}
      </div>
    </div>
  );
}

function action(label: string, onClick: () => void, icon: React.ReactNode) {
  return { label, title: label, onClick, icon } satisfies DetailPanelAction;
}

function useShareAction(
  hash: string | undefined,
  copied: boolean,
  setCopied: (copied: boolean) => void,
) {
  if (!hash) return undefined;
  const label = copied ? "Link copied!" : "Copy link to clipboard";
  const icon = copied ? (
    <Check className="size-4" />
  ) : (
    <Share2 className="size-4" />
  );
  return action(label, () => copySidebarLink(hash, setCopied), icon);
}

async function copySidebarLink(
  hash: string,
  setCopied: (copied: boolean) => void,
) {
  // A shared link always names the year (and the budget stage), so that it
  // shows the same data after the page's latest year changes.
  const { pathname, search } = window.location;
  const route = currentRoute();
  const query = new URLSearchParams({
    [YEAR_PARAM]: String(yearOfPage(route, search)),
  });
  if (pageYears(route)?.stages) query.set(STAGE_PARAM, stageInSearch(search));
  const url = `${window.location.origin}${pathname}?${query}#${hash}`;
  try {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  } catch (error) {
    console.error("Failed to copy URL:", error);
  }
}
