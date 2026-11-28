import type { PcbPlatedHole, SourcePort } from "circuit-json"

export function findPlatedHolePinNumber({
  port,
  hole,
}: {
  port?: SourcePort
  hole?: PcbPlatedHole
}): number | null {
  const hint = port?.port_hints?.find((h) => !Number.isNaN(Number(h)))
  if (hint !== undefined) return Number(hint)

  if (
    port &&
    "pin_number" in port &&
    port.pin_number !== undefined &&
    !Number.isNaN(Number(port.pin_number))
  ) {
    return Number(port.pin_number)
  }

  const holeHint = hole?.port_hints?.find((h) => !Number.isNaN(Number(h)))
  if (holeHint !== undefined) return Number(holeHint)

  return null
}
