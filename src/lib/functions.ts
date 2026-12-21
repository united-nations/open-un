/**
 * CEB Standard II categories, using UN accent tokens separate from SDG and UN80 swatches.
 * Descriptions follow the definitions of CEB Data Standards, Standard II
 * (page 12) and its user guidance (programming countries, peace operations).
 */
export const UN_FUNCTIONS = [
  {
    key: "development",
    label: "Development Assistance",
    color: "var(--color-un-green-shade)",
    description:
      "Activities specifically aimed at promoting the sustainable development of programming countries (countries covered by a UN Resident Coordinator), with the focus on long-term impact.",
  },
  {
    key: "humanitarian",
    label: "Humanitarian Assistance",
    color: "var(--color-un-purple)",
    description:
      "Material or logistical assistance for humanitarian purposes, typically in response to humanitarian crises, including natural and man-made disasters. The primary objective is to save lives, alleviate suffering and maintain human dignity.",
  },
  {
    key: "peace",
    label: "Peace Operations",
    color: "var(--color-un-yellow-shade)",
    description:
      "Activities that deploy civilian, police and military personnel to help countries torn by conflict create conditions for lasting peace: the UN peacekeeping operations and political missions mandated by the Security Council.",
  },
  {
    key: "global",
    label: "Global Agenda and Specialised Assistance",
    color: "var(--color-un-gray-shade)",
    description:
      "Activities that address global and regional challenges without a direct link to development assistance, humanitarian assistance and peace operations, or that support sustainable development, with the focus on long-term impact, in countries that are not programming countries.",
  },
  {
    key: "legacy-other",
    label: "Other (combined Normative and Technical Cooperation)",
    color: "#8b8b8b",
    description:
      "Combined normative and technical cooperation in the pre-2018 classification. This category is not reassigned to the current four functions.",
  },
] as const;
export type UnFunctionKey = (typeof UN_FUNCTIONS)[number]["key"];
export type FunctionAmounts = Partial<Record<UnFunctionKey, number>>;
export interface FunctionExpenseYear {
  year: number;
  total: number;
  functions: FunctionAmounts;
  entities: Record<string, FunctionAmounts>;
}
export interface FunctionExpenses {
  meta: {
    source: string;
    sourceUrl: string;
    downloadUrl: string;
    years: number[];
    classificationStartYear: number;
  };
  data: FunctionExpenseYear[];
}
export const FUNCTION_SERIES = UN_FUNCTIONS.map(
  ({ key, label, color, description }) => ({
    key,
    label,
    color,
    tooltip: description,
  }),
);

/** The element of the Functions chart, which owns the panels of that page. */
export const FUNCTIONS_CHART = "functions-chart";
