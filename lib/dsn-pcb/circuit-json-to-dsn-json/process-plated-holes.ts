import { su } from "@tscircuit/soup-util"
import type { AnyCircuitElement, SourceComponentBase } from "circuit-json"
import {
  createCircularHoleRectangularPadstack,
  createCircularPadstack,
  createOvalPadstack,
} from "lib/utils/create-padstack"
import { findPlatedHolePinNumber } from "lib/utils/find-plated-hole-pin-number"
import { formatDsnRefdes } from "lib/utils/format-dsn-refdes"
import { getComponentValue } from "lib/utils/get-component-value"
import { getFootprintName } from "lib/utils/get-footprint-name"
import { getPadstackName } from "lib/utils/get-padstack-name"
import { applyToPoint, scale } from "transformation-matrix"
import type { ComponentGroup, DsnPcb, Image, Pin } from "../types"

const transformMmToUm = scale(1000)

export function processPlatedHoles(
  componentGroups: ComponentGroup[],
  circuitElements: AnyCircuitElement[],
  pcb: DsnPcb,
  numLayers = 2,
) {
  const processedPadstacks = new Set<string>()

  function ensurePadstack(hole: any): string {
    switch (hole.shape) {
      case "circle": {
        const name = getPadstackName({
          shape: "circle",
          holeDiameter: hole.hole_diameter * 1000,
          outerDiameter: hole.outer_diameter * 1000,
          layer: "all",
        })
        if (!processedPadstacks.has(name)) {
          const d = Math.round(hole.outer_diameter * 1000)
          pcb.library.padstacks.push(
            createCircularPadstack(name, d, d, numLayers),
          )
          processedPadstacks.add(name)
        }
        return name
      }
      case "oval":
      case "pill": {
        const name = getPadstackName({
          shape: hole.shape,
          width: hole.hole_width * 1000,
          height: hole.hole_height * 1000,
          layer: "all",
        })
        if (!processedPadstacks.has(name)) {
          const iW = Math.round(hole.hole_width * 1000)
          const iH = Math.round(hole.hole_height * 1000)
          const oW = Math.round(hole.outer_width * 1000)
          const oH = Math.round(hole.outer_height * 1000)
          pcb.library.padstacks.push(
            createOvalPadstack(name, oW, oH, iW, iH, numLayers),
          )
          processedPadstacks.add(name)
        }
        return name
      }
      case "circular_hole_with_rect_pad": {
        const name = getPadstackName({
          shape: "rect",
          width: hole.rect_pad_width * 1000,
          height: hole.rect_pad_height * 1000,
          layer: "all",
        })
        if (!processedPadstacks.has(name)) {
          const oW = Math.round(hole.rect_pad_width * 1000)
          const oH = Math.round(hole.rect_pad_height * 1000)
          const hD = Math.round(hole.hole_diameter * 1000)
          pcb.library.padstacks.push(
            createCircularHoleRectangularPadstack(name, oW, oH, hD, numLayers),
          )
          processedPadstacks.add(name)
        }
        return name
      }
      default:
        throw new Error(`Unsupported plated-hole shape: ${hole.shape}`)
    }
  }

  function ensureImage(name: string): Image {
    let image = pcb.library.images.find((img) => img.name === name)
    if (!image) {
      image = { name, outlines: [], pins: [] }
      pcb.library.images.push(image)
    }
    return image
  }

  function createNextPinNumberGenerator(image: Image) {
    let current =
      image.pins.reduce((max, p) => {
        const n = Number(
          typeof p.pin_number === "string"
            ? p.pin_number.replace(/pin/i, "")
            : p.pin_number,
        )
        return Number.isNaN(n) ? max : Math.max(max, n)
      }, 0) + 1
    return () => current++
  }

  const componentsByFootprint = new Map<
    string,
    Array<{
      pcbComponentId: string
      componentName: string
      coordinates: { x: number; y: number }
      rotation: number
      value: string
      sourceComponent: SourceComponentBase | undefined
    }>
  >()

  for (const group of componentGroups) {
    const { pcb_component_id, pcb_plated_holes, pcb_smtpads } = group
    if (pcb_plated_holes.length === 0) continue

    const pcbComponent = su(circuitElements)
      .pcb_component.list()
      .find((e) => e.pcb_component_id === pcb_component_id)
    if (!pcbComponent) continue

    const sourceComponent = su(circuitElements)
      .source_component.list()
      .find((e) => e.source_component_id === pcbComponent.source_component_id)

    const footprintName = getFootprintName(sourceComponent, pcbComponent)
    const image = ensureImage(footprintName)
    const nextPinNumber = createNextPinNumberGenerator(image)

    for (const hole of pcb_plated_holes) {
      const padstackName = ensurePadstack(hole)

      const pcbPort = hole.pcb_port_id
        ? su(circuitElements)
            .pcb_port.list()
            .find((e) => e.pcb_port_id === hole.pcb_port_id)
        : undefined
      const sourcePort = pcbPort
        ? su(circuitElements)
            .source_port.list()
            .find((e) => e.source_port_id === pcbPort.source_port_id)
        : undefined

      const pinNumber =
        findPlatedHolePinNumber({ port: sourcePort, hole }) ?? nextPinNumber()

      const pin: Pin = {
        padstack_name: padstackName,
        pin_number: pinNumber,
        x: (Number(hole.x.toFixed(3)) - pcbComponent.center.x) * 1000,
        y: (Number(hole.y.toFixed(3)) - pcbComponent.center.y) * 1000,
      }

      const duplicate = image.pins.some(
        (p) =>
          p.x === pin.x &&
          p.y === pin.y &&
          p.padstack_name === pin.padstack_name,
      )
      if (!duplicate) image.pins.push(pin)
    }

    if (pcb_smtpads.length === 0) {
      const key = footprintName
      if (!componentsByFootprint.has(key)) componentsByFootprint.set(key, [])

      componentsByFootprint.get(key)!.push({
        pcbComponentId: pcb_component_id,
        componentName:
          sourceComponent?.name || pcbComponent.pcb_component_id || "Unknown",
        coordinates: applyToPoint(transformMmToUm, pcbComponent.center),
        rotation: pcbComponent.rotation || 0,
        value: getComponentValue(sourceComponent),
        sourceComponent,
      })
    }
  }

  for (const [footprint, comps] of componentsByFootprint) {
    const places = comps.map((c) => ({
      refdes: formatDsnRefdes({
        componentName: c.componentName,
        sourceComponentId: c.sourceComponent?.source_component_id,
        pcbComponentId: c.pcbComponentId,
      }),
      x: c.coordinates.x,
      y: c.coordinates.y,
      side: "front" as const,
      rotation: c.rotation % 90,
      PN: c.value,
    }))
    const existingPlacement = pcb.placement.components.find(
      (comp) => comp.name === footprint,
    )
    if (existingPlacement) {
      existingPlacement.places.push(...places)
    } else {
      pcb.placement.components.push({
        name: footprint,
        places,
      })
    }
  }
}
