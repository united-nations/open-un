import memberStates from "@/lib/search/member-states.json";
import { fold } from "@/lib/search/index";

/**
 * The names that find a Member State in a chart search and its list: the
 * name, the ISO3 code and the aliases in `src/lib/search/member-states.json`
 * ("USA", "Czech Republic", "Cote d'Ivoire"). A label is looked up by its
 * exact folded name or alias; nothing is matched by a guess.
 */
const MEMBER_STATE_TERMS = new Map<string, readonly string[]>();
for (const state of memberStates.memberStates) {
  const terms = [state.name, state.iso3, ...state.aliases];
  for (const name of [state.name, ...state.aliases])
    MEMBER_STATE_TERMS.set(fold(name), terms);
}

/**
 * The search keywords of a row labelled `label`: the Member State's name,
 * ISO3 code and aliases, or none when the label is not a Member State.
 */
export function memberStateKeywords(label: string): readonly string[] {
  return MEMBER_STATE_TERMS.get(fold(label)) ?? [];
}
