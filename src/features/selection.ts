export function toggleRange(selection: string[], visible: string[], add: boolean) {
  const next = new Set(selection)
  for (const key of visible) {
    if (add) next.add(key)
    else next.delete(key)
  }
  return Array.from(next)
}
export function selectionInfo(selection: string[], visible: string[]) {
  const selected = new Set(selection)
  const count = visible.filter((id) => selected.has(id)).length
  return {
    hidden: selection.length - count,
    all: count > 0 && count === visible.length,
    some: count > 0 && count < visible.length,
  }
}
