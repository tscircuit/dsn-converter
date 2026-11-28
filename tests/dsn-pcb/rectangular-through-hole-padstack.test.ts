import { expect, test } from "bun:test"
import type { AnyCircuitElement } from "circuit-json"
import {
  type DsnPcb,
  convertCircuitJsonToDsnString,
  parseDsnToDsnJson,
} from "lib"
import { convertDsnJsonToCircuitJson } from "../../lib/dsn-pcb/dsn-json-to-circuit-json/convert-dsn-json-to-circuit-json"

test("DSN import converts rectangular and polygon F.Cu+B.Cu padstacks into pcb_plated_hole", () => {
  const sourceCircuit: AnyCircuitElement[] = [
    {
      type: "pcb_board",
      pcb_board_id: "board_1",
      center: { x: 0, y: 0 },
      width: 12,
      height: 12,
      thickness: 1.6,
      num_layers: 2,
      material: "fr4",
    },
    {
      type: "pcb_component",
      pcb_component_id: "comp_j1",
      source_component_id: "src_comp_j1",
      center: { x: 0, y: 0 },
      width: 5,
      height: 2.5,
      layer: "top",
      rotation: 0,
      obstructs_within_bounds: true,
    },
    {
      type: "pcb_plated_hole",
      pcb_plated_hole_id: "ph_rect_pin1",
      pcb_component_id: "comp_j1",
      shape: "circular_hole_with_rect_pad",
      hole_shape: "circle",
      pad_shape: "rect",
      x: -1.27,
      y: 0,
      hole_diameter: 0.8,
      rect_pad_width: 1.6,
      rect_pad_height: 1.8,
      hole_offset_x: 0,
      hole_offset_y: 0,
      layers: ["top", "bottom"],
      port_hints: ["1"],
    },
    {
      type: "pcb_plated_hole",
      pcb_plated_hole_id: "ph_circle_pin2",
      pcb_component_id: "comp_j1",
      shape: "circle",
      x: 1.27,
      y: 0,
      hole_diameter: 0.8,
      outer_diameter: 1.6,
      layers: ["top", "bottom"],
      port_hints: ["2"],
    },
  ]

  const dsnString = convertCircuitJsonToDsnString(sourceCircuit)
  const dsnJson = parseDsnToDsnJson(dsnString) as DsnPcb
  const imported = convertDsnJsonToCircuitJson(dsnJson)

  const platedHoles: Extract<AnyCircuitElement, { type: "pcb_plated_hole" }>[] =
    []
  const smtPads: Extract<AnyCircuitElement, { type: "pcb_smtpad" }>[] = []
  for (const el of imported) {
    if (el.type === "pcb_plated_hole") platedHoles.push(el)
    if (el.type === "pcb_smtpad") smtPads.push(el)
  }

  expect(smtPads).toHaveLength(0)
  expect(platedHoles).toHaveLength(2)

  const rectHole = platedHoles.find(
    (hole) => hole.shape === "circular_hole_with_rect_pad",
  )
  expect(rectHole).toBeDefined()
  if (rectHole?.shape === "circular_hole_with_rect_pad") {
    expect(rectHole.rect_pad_width).toBeCloseTo(1.6, 3)
    expect(rectHole.rect_pad_height).toBeCloseTo(1.8, 3)
    expect(rectHole.layers).toEqual(["top", "bottom"])
  }
})
