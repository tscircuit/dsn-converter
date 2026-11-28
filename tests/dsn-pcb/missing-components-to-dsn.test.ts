import { expect, test } from "bun:test"
import type { AnyCircuitElement } from "circuit-json"
import {
  type DsnPcb,
  convertCircuitJsonToDsnJson,
  convertCircuitJsonToDsnString,
  convertDsnPcbToCircuitJson,
  parseDsnToDsnJson,
} from "lib"
import rp2040CircuitJson from "../assets/repro/rp2040-module.json"

test("preserves PCB components without source_component and pads without source_port when converting circuit json to dsn", () => {
  const baseElements = (rp2040CircuitJson as AnyCircuitElement[]).map((el) =>
    el.type === "source_port" ? { ...el, port_hints: [el.name] } : el,
  )
  const baseSmtPadCount = baseElements.filter(
    (el) => el.type === "pcb_smtpad",
  ).length

  const circuitJson: AnyCircuitElement[] = [
    ...baseElements,
    {
      type: "pcb_component",
      pcb_component_id: "pcb_component_unlinked_smd",
      source_component_id: "",
      center: { x: 12, y: 12 },
      width: 3,
      height: 1.5,
      layer: "top",
      rotation: 0,
      obstructs_within_bounds: false,
    },
    {
      type: "pcb_smtpad",
      pcb_smtpad_id: "pcb_smtpad_unlinked_1",
      pcb_component_id: "pcb_component_unlinked_smd",
      shape: "rect",
      x: 11,
      y: 12,
      width: 0.8,
      height: 0.8,
      layer: "top",
      port_hints: ["1"],
    },
    {
      type: "pcb_smtpad",
      pcb_smtpad_id: "pcb_smtpad_unlinked_2",
      pcb_component_id: "pcb_component_unlinked_smd",
      shape: "rect",
      x: 13,
      y: 12,
      width: 0.8,
      height: 0.8,
      layer: "top",
    },
  ]

  const dsnJson = convertCircuitJsonToDsnJson(circuitJson)
  const placedRefdes = dsnJson.placement.components.flatMap((comp) =>
    comp.places.map((place) => place.refdes),
  )

  expect(placedRefdes).toContain("pcb_component_unlinked_smd")

  const unlinkedSmdImage = dsnJson.library.images.find(
    (img) => img.name === "pcb_component_unlinked_smd:3.0000x1.5000_mm",
  )
  expect(unlinkedSmdImage?.pins).toHaveLength(2)
  expect(unlinkedSmdImage?.pins.map((p) => Number(p.pin_number))).toEqual([
    1, 2,
  ])

  const dsnString = convertCircuitJsonToDsnString(circuitJson)
  const parsedDsn = parseDsnToDsnJson(dsnString) as DsnPcb
  const roundTripped = convertDsnPcbToCircuitJson(parsedDsn)

  const roundTrippedSmtPads = roundTripped.filter(
    (el) => el.type === "pcb_smtpad",
  )
  expect(roundTrippedSmtPads.length).toBeGreaterThanOrEqual(baseSmtPadCount + 2)
})
