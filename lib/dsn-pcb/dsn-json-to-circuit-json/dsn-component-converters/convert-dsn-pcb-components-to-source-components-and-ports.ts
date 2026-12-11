import type { AnySourceComponent, PcbPort, SourcePort } from "circuit-json"
import type { DsnPcb } from "lib/dsn-pcb/types"
import {
  isThruHolePadstack,
  resolvePadstackLayerForSide,
  transformDsnLocalOffsetToBoardOffset,
} from "lib/utils/transform-dsn-placement"
import { type Matrix, applyToPoint } from "transformation-matrix"

export const convertDsnPcbComponentsToSourceComponentsAndPorts = ({
  dsnPcb,
  transformDsnUnitToMm,
}: {
  dsnPcb: DsnPcb
  transformDsnUnitToMm: Matrix
}): Array<AnySourceComponent | SourcePort | PcbPort> => {
  const result: Array<AnySourceComponent | SourcePort | PcbPort> = []

  // Map to store image and padstack definitions for component lookup
  const imageMap = new Map(dsnPcb.library.images.map((img) => [img.name, img]))
  const padstackMap = new Map(
    dsnPcb.library.padstacks.map((padstack) => [padstack.name, padstack]),
  )

  for (const component of dsnPcb.placement.components) {
    const image = imageMap.get(component.name)
    if (!image) continue

    // Create source component for each place
    component.places.forEach((place) => {
      const sourceComponent: AnySourceComponent = {
        type: "source_component",
        source_component_id: `sc_${component.name}_${place.refdes}`,
        name: place.refdes,
        display_value: place.PN,
        // Default to simple_chip if no specific type can be determined
        ftype: "simple_chip",
      }
      result.push(sourceComponent)

      // Create ports for each pin in the image
      if (image.pins) {
        for (const pin of image.pins) {
          const port: SourcePort = {
            type: "source_port",
            source_port_id: `source_port_${component.name}-Pad${pin.pin_number}_${place.refdes}`,
            source_component_id: sourceComponent.source_component_id,
            name: `${place.refdes}-${pin.pin_number}`,
            pin_number: Number(pin.pin_number),
            port_hints: [],
          }
          // Handle case where place coordinates might be null/undefined
          const placeX = place.x || 0
          const placeY = place.y || 0
          const rotatedPinOffset = transformDsnLocalOffsetToBoardOffset(
            { x: pin.x, y: pin.y },
            place,
          )
          const pcb_port_center = applyToPoint(transformDsnUnitToMm, {
            x: placeX + rotatedPinOffset.x,
            y: placeY + rotatedPinOffset.y,
          })
          const padstack = padstackMap.get(pin.padstack_name)
          const layers: Array<"top" | "bottom"> =
            padstack && isThruHolePadstack(padstack)
              ? ["top", "bottom"]
              : [resolvePadstackLayerForSide(padstack, place.side)]
          const pcb_port: PcbPort = {
            pcb_port_id: `pcb_port_${component.name}-Pad${pin.pin_number}_${place.refdes}`,
            type: "pcb_port",
            source_port_id: port.source_port_id,
            pcb_component_id: `${component.name}_${place.refdes}`,
            x: pcb_port_center.x,
            y: pcb_port_center.y,
            layers,
          }
          result.push(port, pcb_port)
        }
      }
    })
  }

  return result
}
