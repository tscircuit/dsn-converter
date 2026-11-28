import type { PcbSmtPad, SourcePort } from "circuit-json"

export function resolvePinNumber({
  sourcePort,
  pad,
  defaultPinNumber = 1,
}: {
  sourcePort?: SourcePort
  pad: PcbSmtPad
  defaultPinNumber?: number | string
}): number | string {
  const numericSourceHint = sourcePort?.port_hints?.find(
    (hint) => !Number.isNaN(Number(hint)),
  )
  if (numericSourceHint !== undefined) {
    return numericSourceHint
  }

  if (
    sourcePort &&
    "pin_number" in sourcePort &&
    sourcePort.pin_number !== undefined &&
    !Number.isNaN(Number(sourcePort.pin_number))
  ) {
    return sourcePort.pin_number
  }

  const numericPadHint = pad.port_hints?.find(
    (hint) => !Number.isNaN(Number(hint)),
  )
  if (numericPadHint !== undefined) {
    return numericPadHint
  }

  const allHints = [
    ...(sourcePort?.port_hints ?? []),
    ...(pad.port_hints ?? []),
    ...(sourcePort?.name ? [sourcePort.name] : []),
  ]
  for (const hint of allHints) {
    const match = /^pin[_-]?(\d+)$/i.exec(hint.trim())
    if (match) {
      return Number(match[1])
    }
  }

  return defaultPinNumber
}
