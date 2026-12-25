import type { PcbPlatedHole } from "circuit-json"
import Debug from "debug"
import type { DsnPcb, Padstack } from "lib/dsn-pcb/types"
import { parsePadstackName } from "lib/utils/get-padstack-name"
import { type Matrix, applyToPoint } from "transformation-matrix"

const debug = Debug("dsn-converter:convertPadstacksToPlatedHoles")

// Layer name sets for front and back copper — covers KiCad (F.Cu/B.Cu) and
// Freerouting/other tools (Top/Bottom)
const FRONT_COPPER = new Set(["F.Cu", "Top", "F_Cu"])
const BACK_COPPER = new Set(["B.Cu", "Bottom", "B_Cu"])

export function isThruHolePadstack(padstack: Padstack): boolean {
  const layers = padstack.shapes.map((s) => s.layer)
  return (
    layers.some((l) => FRONT_COPPER.has(l)) &&
    layers.some((l) => BACK_COPPER.has(l))
  )
}

function isApproximatelyEqual(a: number, b: number) {
  return Math.abs(a - b) < 1e-6
}

function getPolygonBoundsDimensions(coordinates: number[]) {
  if (coordinates.length < 6) return null
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (let i = 0; i < coordinates.length; i += 2) {
    const x = coordinates[i]
    const y = coordinates[i + 1]
    minX = Math.min(minX, x)
    maxX = Math.max(maxX, x)
    minY = Math.min(minY, y)
    maxY = Math.max(maxY, y)
  }
  return {
    width: Math.abs(maxX - minX) / 1000,
    height: Math.abs(maxY - minY) / 1000,
  }
}

export function convertPadstacksToPlatedHoles(
  pcb: DsnPcb,
  dsnToCircuitJsonTransform: Matrix,
): PcbPlatedHole[] {
  const platedHoles: PcbPlatedHole[] = []
  const { padstacks, images } = pcb.library

  debug("processing through-hole padstacks...")
  images.forEach((image) => {
    const componentId = image.name
    const placementComponent = pcb.placement.components.find(
      (comp) => comp.name === componentId,
    )

    if (!placementComponent) {
      return
    }

    placementComponent.places.forEach((place) => {
      const { x: compX, y: compY } = place

      image.pins.forEach((pin) => {
        const padstack = padstacks.find((p) => p.name === pin.padstack_name)
        if (!padstack || !isThruHolePadstack(padstack)) {
          return
        }

        const { x: circuitX, y: circuitY } = applyToPoint(
          dsnToCircuitJsonTransform,
          {
            x: (compX || 0) + pin.x,
            y: (compY || 0) + pin.y,
          },
        )

        const commonIds = {
          pcb_component_id: `${componentId}_${place.refdes}`,
          pcb_port_id: `pcb_port_${componentId}-Pad${pin.pin_number}_${place.refdes}`,
          port_hints: [pin.pin_number.toString()],
        }
        const pcbPlatedHoleId = `pcb_plated_hole_${componentId}_${place.refdes}_${pin.pin_number}`
        const parsedPadstackName = parsePadstackName(padstack.name)

        const circleShape = padstack.shapes.find(
          (s) => s.shapeType === "circle",
        )
        if (circleShape && circleShape.shapeType === "circle") {
          const outerDiameter = circleShape.diameter / 1000
          const holeDiameter =
            padstack.hole?.diameter !== undefined
              ? padstack.hole.diameter / 1000
              : parsedPadstackName?.shape === "circle"
                ? parsedPadstackName.holeDiameter
                : outerDiameter * 0.6

          platedHoles.push({
            type: "pcb_plated_hole",
            pcb_plated_hole_id: pcbPlatedHoleId,
            ...commonIds,
            shape: "circle",
            x: circuitX,
            y: circuitY,
            outer_diameter: outerDiameter,
            hole_diameter: holeDiameter,
            layers: ["top", "bottom"],
          })
          return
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
            const parsedNameMatchesOuterDimensions =
              parsedPadstackName?.shape === "oval" &&
              isApproximatelyEqual(parsedPadstackName.width, outerWidth) &&
              isApproximatelyEqual(parsedPadstackName.height, outerHeight)

            if (
              parsedPadstackName?.shape === "oval" &&
              !parsedNameMatchesOuterDimensions
            ) {
              holeWidth = parsedPadstackName.width
              holeHeight = parsedPadstackName.height
            } else {
              holeWidth = outerWidth * 0.6
              holeHeight = outerHeight * 0.6
            }
          }

          platedHoles.push({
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
          })
          return
        }

        const rectShape = padstack.shapes.find((s) => s.shapeType === "rect")
        const polygonShape = padstack.shapes.find(
          (s) => s.shapeType === "polygon",
        )
        const rectDimensions = rectShape
          ? {
              width:
                Math.abs(rectShape.coordinates[2] - rectShape.coordinates[0]) /
                1000,
              height:
                Math.abs(rectShape.coordinates[3] - rectShape.coordinates[1]) /
                1000,
            }
          : polygonShape
            ? getPolygonBoundsDimensions(polygonShape.coordinates)
            : null

        if (rectDimensions) {
          const holeDiameter =
            padstack.hole?.diameter !== undefined
              ? padstack.hole.diameter / 1000
              : Math.min(rectDimensions.width, rectDimensions.height) * 0.6

          platedHoles.push({
            type: "pcb_plated_hole",
            pcb_plated_hole_id: pcbPlatedHoleId,
            ...commonIds,
            shape: "circular_hole_with_rect_pad",
            hole_shape: "circle",
            pad_shape: "rect",
            x: circuitX,
            y: circuitY,
            hole_offset_x: 0,
            hole_offset_y: 0,
            rect_pad_width: rectDimensions.width,
            rect_pad_height: rectDimensions.height,
            hole_diameter: holeDiameter,
            layers: ["top", "bottom"],
          })
        }
      })
    })
  })

  return platedHoles
}
