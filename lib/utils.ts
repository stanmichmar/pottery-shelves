/** A.1.L <-> A.1.R  (returns null if slot is not a half-shelf) */
export function mateOf(slotId: string): string | null {
  const m = slotId.match(/^([A-Z])\.(\d)\.(L|R)$/i)
  if (!m) return null
  const side = m[3].toUpperCase() === 'L' ? 'R' : 'L'
  return `${m[1].toUpperCase()}.${m[2]}.${side}`
}
