/**
 * Preview only (?filter_sheet_navid=1). The search API leaves a switch filter («کمترین معطلی», «خوش برخورد», …) out of its answer
 * when no doctor matches it under the current choices — so a chip / row used to vanish right after another filter was picked.
 * Here the switches seen for the same city + specialty are remembered (for this page visit) and a missing one is put back in its
 * place, marked `disabled`: it stays where it was, greyed, and cannot be chosen.
 */
type AnyFilter = { name: string; title: string; type: string; items?: unknown[]; disabled?: boolean };

const seen = new Map<string, AnyFilter[]>();

export const resetRememberedSwitches = () => seen.clear();

export function withRememberedSwitches<T extends AnyFilter>(key: string, filters: T[], remember = true): T[] {
  const current = filters.filter(f => f.type === 'switch');
  const known = [...(seen.get(key) ?? [])];
  if (remember) {
    current.forEach((f, i) => {
      if (known.some(k => k.name === f.name)) return;
      // keep the API's order: a new switch goes right after the one that precedes it in this answer
      const prev = current[i - 1];
      const at = prev ? known.findIndex(k => k.name === prev.name) + 1 : 0;
      known.splice(at, 0, { name: f.name, title: f.title, type: 'switch', items: [] });
    });
    seen.set(key, known);
  }
  if (known.every(k => current.some(c => c.name === k.name))) return filters;

  const merged = known.map(k => current.find(c => c.name === k.name) ?? ({ ...k, disabled: true } as T));
  const rest = filters.filter(f => f.type !== 'switch');
  const firstSwitch = filters.findIndex(f => f.type === 'switch');
  // no switch at all in this answer: they go after the last radio group, where the API normally lists them
  const lastRadio = rest.reduce((at, f, i) => (f.type === 'radio' ? i : at), -1);
  const at = firstSwitch >= 0 ? firstSwitch : lastRadio + 1;
  return [...rest.slice(0, at), ...merged, ...rest.slice(at)];
}
