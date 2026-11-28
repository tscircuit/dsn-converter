import type { PcbPlatedHole } from "circuit-json"
import type { Padstack } from "lib/dsn-pcb/types"
import type { ParsedPadstackName } from "lib/utils/get-padstack-name"

export interface ThruHolePadstackOptions {
  padstack: Padstack
  pcbPlatedHoleId: string
  pcbComponentId: string
  pcbPortId: string
  portHints: string[]
  circuitX: number
  circuitY: number
  parsedPadstackName: ParsedPadstackName | null
  rectDimsFromPolygon: { width: number; height: number } | null
  polygonOutline: Array<{ x: number; y: number }> | null
}

export function convertThruHolePadstackToPlatedHole(
  opts: ThruHolePadstackOptions,
): PcbPlatedHole | null {
  const {
    padstack,
    pcbPlatedHoleId,
    pcbComponentId,
    pcbPortId,
    portHints,
    circuitX,
    circuitY,
    parsedPadstackName,
    rectDimsFromPolygon,
    polygonOutline,
  } = opts

  const commonIds = {
    pcb_component_id: pcbComponentId,
    pcb_port_id: pcbPortId,
    port_hints: portHints,
  }

  const circleShape = padstack.shapes.find((s) => s.shapeType === "circle")
  if (circleShape && circleShape.shapeType === "circle") {
    const outerDiameter = circleShape.diameter / 1000
    const holeDiameter =
      padstack.hole?.diameter !== undefined
        ? padstack.hole.diameter / 1000
        : parsedPadstackName?.shape === "circle"
          ? parsedPadstackName.holeDiameter
          : outerDiameter * 0.6

    return {
      type: "pcb_plated_hole",
      pcb_plated_hole_id: pcbPlatedHoleId,
      ...commonIds,
      shape: "circle",
      x: circuitX,
      y: circuitY,
      outer_diameter: outerDiameter,
      hole_diameter: holeDiameter,
      layers: ["top", "bottom"],
    }
  }

  const pathShape = padstack.shapes.find((s) => s.shapeType === "path")
  if (pathShape && pathShape.shapeType === "path") {
    const [x1, y1, x2, y2] = pathShape.coordinates
    const strokeWidth = pathShape.width / 1000
    const endpointDist = Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2) / 1000
    const isHorizontal = Math.abs(x2 - x1) >= Math.abs(y2 - y1)
    const major = endpointDist + strokeWidth
    const minor = strokeWidth
    const outerWidth = isHorizontal ? major : minor
    const outerHeight = isHorizontal ? minor : major

    let holeWidth: number
    let holeHeight: number
    if (padstack.hole?.width !== undefined) {
      holeWidth = padstack.hole.width / 1000
      holeHeight = (padstack.hole.height ?? padstack.hole.width) / 1000
    } else {
      const matchesOuter =
        parsedPadstackName?.shape === "oval" &&
        Math.abs(parsedPadstackName.width - outerWidth) < 1e-6 &&
        Math.abs(parsedPadstackName.height - outerHeight) < 1e-6

      if (parsedPadstackName?.shape === "oval" && !matchesOuter) {
        holeWidth = parsedPadstackName.width
        holeHeight = parsedPadstackName.height
      } else {
        holeWidth = outerWidth * 0.6
        holeHeight = outerHeight * 0.6
      }
    }

    return {
      type: "pcb_plated_hole",
      pcb_plated_hole_id: pcbPlatedHoleId,
      ...commonIds,
      shape: "oval",
      x: circuitX,
      y: circuitY,
      outer_width: outerWidth,
      outer_height: outerHeight,
      hole_width: holeWidth,
      hole_height: holeHeight,
      ccw_rotation: 0,
      layers: ["top", "bottom"],
    }
  }

  const rectShape = padstack.shapes.find((s) => s.shapeType === "rect")
  if (rectShape && rectShape.shapeType === "rect") {
    const [x1, y1, x2, y2] = rectShape.coordinates
    const rectPadWidth = Math.abs(x2 - x1) / 1000
    const rectPadHeight = Math.abs(y2 - y1) / 1000
    const holeDiameter =
      padstack.hole?.diameter !== undefined
        ? padstack.hole.diameter / 1000
        : Math.min(rectPadWidth, rectPadHeight) * 0.6

    return {
      type: "pcb_plated_hole",
      pcb_plated_hole_id: pcbPlatedHoleId,
      ...commonIds,
      shape: "circular_hole_with_rect_pad",
      hole_shape: "circle",
      pad_shape: "rect",
      x: circuitX,
      y: circuitY,
      rect_pad_width: rectPadWidth,
      rect_pad_height: rectPadHeight,
      hole_diameter: holeDiameter,
      hole_offset_x: 0,
      hole_offset_y: 0,
      layers: ["top", "bottom"],
    }
  }

  if (rectDimsFromPolygon) {
    const holeDiameter =
      padstack.hole?.diameter !== undefined
        ? padstack.hole.diameter / 1000
        : Math.min(rectDimsFromPolygon.width, rectDimsFromPolygon.height) * 0.6

    return {
      type: "pcb_plated_hole",
      pcb_plated_hole_id: pcbPlatedHoleId,
      ...commonIds,
      shape: "circular_hole_with_rect_pad",
      hole_shape: "circle",
      pad_shape: "rect",
      x: circuitX,
      y: circuitY,
      rect_pad_width: rectDimsFromPolygon.width,
      rect_pad_height: rectDimsFromPolygon.height,
      hole_diameter: holeDiameter,
      hole_offset_x: 0,
      hole_offset_y: 0,
      layers: ["top", "bottom"],
    }
  }

  if (polygonOutline && polygonOutline.length >= 3) {
    const xs = polygonOutline.map((pt) => pt.x)
    const ys = polygonOutline.map((pt) => pt.y)
    const minSpan = Math.min(
      Math.max(...xs) - Math.min(...xs),
      Math.max(...ys) - Math.min(...ys),
    )
    const holeDiameter =
      padstack.hole?.diameter !== undefined
        ? padstack.hole.diameter / 1000
        : minSpan * 0.6

    return {
      type: "pcb_plated_hole",
      pcb_plated_hole_id: pcbPlatedHoleId,
      ...commonIds,
      shape: "hole_with_polygon_pad",
      hole_shape: "circle",
      hole_diameter: holeDiameter,
      pad_outline: polygonOutline,
      hole_offset_x: 0,
      hole_offset_y: 0,
      x: circuitX,
      y: circuitY,
      layers: ["top", "bottom"],
    }
  }

  return null
}
