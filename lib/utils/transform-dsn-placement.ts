import type { Padstack } from "lib/dsn-pcb/types"

// Layer name sets for front and back copper — covers KiCad (F.Cu/B.Cu) and
// Freerouting/other tools (Top/Bottom)
export const FRONT_COPPER = new Set(["F.Cu", "Top", "F_Cu"])
export const BACK_COPPER = new Set(["B.Cu", "Bottom", "B_Cu"])

export function isThruHolePadstack(padstack: Padstack): boolean {
  const layers = padstack.shapes.map((s) => s.layer)
  return (
    layers.some((l) => FRONT_COPPER.has(l)) &&
    layers.some((l) => BACK_COPPER.has(l))
  )
}

export function isBackSide(side?: string): boolean {
  return side === "back" || side === "bottom"
}

export function normalizeRotationDeg(rotation = 0): number {
  const normalized = ((rotation % 360) + 360) % 360
  return Math.abs(normalized - 360) < 1e-9 ? 0 : normalized
}

export function isApproximatelyEqualAngle(a: number, b: number): boolean {
  return Math.abs(a - b) < 1e-6
}

/**
 * Transform a footprint-local offset (in DSN units) into a board-space offset
 * relative to the placement origin `(place.x, place.y)`.
 *
 * Per the Specctra DSN specification, placing an image on `back` mirrors local
 * X (`x -> -x`) before applying the counter-clockwise `<rotation>` (in degrees,
 * viewed from the front/top side).
 */
export function transformDsnLocalOffsetToBoardOffset(
  offset: { x: number; y: number },
  place: { side?: string; rotation?: number },
): { x: number; y: number } {
  const mx = isBackSide(place.side) ? -offset.x : offset.x
  const my = offset.y
  const rot = normalizeRotationDeg(place.rotation ?? 0)

  if (isApproximatelyEqualAngle(rot, 0)) {
    return { x: mx === 0 ? 0 : mx, y: my === 0 ? 0 : my }
  }
  if (isApproximatelyEqualAngle(rot, 90)) {
    return { x: my === 0 ? 0 : -my, y: mx === 0 ? 0 : mx }
  }
  if (isApproximatelyEqualAngle(rot, 180)) {
    return { x: mx === 0 ? 0 : -mx, y: my === 0 ? 0 : -my }
  }
  if (isApproximatelyEqualAngle(rot, 270)) {
    return { x: my === 0 ? 0 : my, y: mx === 0 ? 0 : -mx }
  }

  const rad = (rot * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const rx = mx * cos - my * sin
  const ry = mx * sin + my * cos
  return {
    x: rx === 0 ? 0 : rx,
    y: ry === 0 ? 0 : ry,
  }
}

export function resolvePadstackLayerForSide(
  padstack: Padstack | undefined,
  side?: string,
): "top" | "bottom" {
  const rawLayer = padstack?.shapes[0]?.layer
  const baseLayer: "top" | "bottom" = rawLayer
    ? BACK_COPPER.has(rawLayer) || rawLayer.includes("B.")
      ? "bottom"
      : "top"
    : "top"

  if (isBackSide(side)) {
    return baseLayer === "top" ? "bottom" : "top"
  }
  return baseLayer
}
