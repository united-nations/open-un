/** Sample words for the FAQ filter; a test checks each finds a question. */
export const FAQ_FILTER_EXAMPLES = ["World Bank", "UNHCR", "proposed"];

/** Lower case without diacritics, so "cote" finds "Côte". */
export function foldText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/** Every word of the query occurs in the question, short answer or aliases. */
export function faqMatches(
  faq: { question: string; short: string; aliases: readonly string[] },
  query: string,
): boolean {
  const words = foldText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const text = foldText([faq.question, faq.short, ...faq.aliases].join(" "));
  return words.every((word) => text.includes(word));
}
