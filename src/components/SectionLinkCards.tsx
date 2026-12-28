import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SYSTEM_ASSESSMENTS_PATH } from "@/lib/navigation";

export const LINK_DESCRIPTIONS: Record<string, string> = {
  "/system/organizations": "Revenue and expenditure across UN organizations.",
  "/system/contributors": "Who funds the UN System, and how.",
  [SYSTEM_ASSESSMENTS_PATH]:
    "Assessments payable, payments received and outstanding balances.",
  "/system/locations": "Expenditure by country and region.",
  "/system/functions": "Expenditure across the four UN System functions.",
  "/system/goals": "Expenditure across the 17 Sustainable Development Goals.",
  "/system/pooled-funds":
    "Contributors and recipients of the MPTFO and OCHA pooled funds.",
  "/system/activities":
    "Projects and programme activities of six organizations, by country.",
  "/secretariat": "Overview of Secretariat expenditure across funding sources.",
  "/secretariat/programme-budget":
    "Allocations and expenditure by budget part, section and entity.",
  "/secretariat/programme-budget/contributors":
    "Member State assessments, payment status and reported outstanding balances.",
  "/secretariat/peacekeeping-budget":
    "Budgets and expenditure of each mission and support office.",
  "/secretariat/peacekeeping-budget/contributors":
    "Member State assessments by peacekeeping mission.",
  "/secretariat/peacekeeping-budget/peace-operations":
    "Peacekeeping operations and special political missions, across their separate budgets.",
  "/secretariat/trust-funds":
    "Expenditure by trust fund, from the Secretariat’s trust-fund schedules.",
  "/secretariat/trust-funds/contributors":
    "Contributions and transfers by trust fund, from the trust-fund schedules.",
};

export function SectionLinkCards({
  links,
  columns = 1,
}: {
  links: readonly { href: string; label: string; detail?: ReactNode }[];
  columns?: 1 | 2 | 3;
}) {
  return (
    <ul
      className={`mt-4 grid gap-2 ${columns === 3 ? "grid-cols-1 sm:grid-cols-3" : columns === 2 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"}`}
    >
      {links.map((link) => (
        <li key={link.href} className="min-w-0">
          <Link
            href={link.href}
            className="flex h-full min-h-12 items-center justify-between gap-4 bg-gray-100 px-3 py-2 text-sm text-gray-800 transition-colors hover:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-un-blue"
          >
            <span className="min-w-0">
              <span className="block font-semibold">{link.label}</span>
              <span className="mt-0.5 block text-gray-600">
                {LINK_DESCRIPTIONS[link.href]}
              </span>
              {link.detail && (
                <span className="mt-2 block text-gray-800">{link.detail}</span>
              )}
            </span>
            <ArrowRight className="size-6 shrink-0" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
