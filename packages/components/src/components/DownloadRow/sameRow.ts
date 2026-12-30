interface Keyed<Item> {
  states: Record<string, Item>
  rates: Record<string, unknown>
}

export function hasSameRowProps<Item, Props extends Keyed<Item>>(
  previous: Props,
  next: Props,
  keys: string[]
): boolean {
  const names = new Set([...Object.keys(previous), ...Object.keys(next)]) as Set<keyof Props>
  for (const name of names) {
    if (name === 'states' || name === 'rates') continue
    if (!Object.is(previous[name], next[name])) return false
  }
  return keys.every(
    (key) =>
      Object.is(previous.states[key], next.states[key]) &&
      Object.is(previous.rates[key], next.rates[key])
  )
}
