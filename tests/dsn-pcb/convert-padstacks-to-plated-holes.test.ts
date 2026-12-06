import { expect, test } from "bun:test"
import type { AnyCircuitElement, PcbPlatedHole } from "circuit-json"
import {
  type DsnPcb,
  convertCircuitJsonToDsnJson,
  convertDsnPcbToCircuitJson,
  convertPadstacksToPlatedHoles,
  parseDsnToDsnJson,
} from "lib"
import { scale } from "transformation-matrix"

test("convertPadstacksToPlatedHoles is exported and converts circle, oval, and rect-pad through-hole padstacks", () => {
  expect(typeof convertPadstacksToPlatedHoles).toBe("function")

  const circuitJson: AnyCircuitElement[] = [
    {
      type: "pcb_board",
      pcb_board_id: "pcb_board_0",
      center: { x: 0, y: 0 },
      width: 20,
      height: 20,
      thickness: 1.6,
      num_layers: 2,
      material: "fr4",
    },
    {
      type: "source_component",
      source_component_id: "source_component_0",
      name: "J1",
      ftype: "simple_pin_header",
      pin_count: 3,
      gender: "male",
    },
    {
      type: "pcb_component",
      pcb_component_id: "pcb_component_0",
      source_component_id: "source_component_0",
      center: { x: 0, y: 0 },
      width: 6,
      height: 3,
      rotation: 0,
      layer: "top",
      obstructs_within_bounds: true,
    },
    {
      type: "pcb_plated_hole",
      pcb_plated_hole_id: "pcb_plated_hole_0",
      pcb_component_id: "pcb_component_0",
      shape: "circular_hole_with_rect_pad",
      hole_shape: "circle",
      pad_shape: "rect",
      x: -2.54,
      y: 0,
      hole_offset_x: 0,
      hole_offset_y: 0,
      rect_pad_width: 1.8,
      rect_pad_height: 1.8,
      hole_diameter: 1.0,
      layers: ["top", "bottom"],
      port_hints: ["1"],
    },
    {
      type: "pcb_plated_hole",
      pcb_plated_hole_id: "pcb_plated_hole_1",
      pcb_component_id: "pcb_component_0",
      shape: "circle",
      x: 0,
      y: 0,
      outer_diameter: 1.8,
      hole_diameter: 1.0,
      layers: ["top", "bottom"],
      port_hints: ["2"],
    },
    {
      type: "pcb_plated_hole",
      pcb_plated_hole_id: "pcb_plated_hole_2",
      pcb_component_id: "pcb_component_0",
      shape: "pill",
      x: 2.54,
      y: 0,
      outer_width: 2.4,
      outer_height: 1.4,
      hole_width: 1.4,
      hole_height: 0.8,
      ccw_rotation: 0,
      layers: ["top", "bottom"],
      port_hints: ["3"],
    },
  ]

  const dsnJson = convertCircuitJsonToDsnJson(circuitJson)
  const holes = convertPadstacksToPlatedHoles(dsnJson, scale(1 / 1000))

  expect(holes.length).toBe(3)

  const rectHole = holes.find(
    (h) => h.shape === "circular_hole_with_rect_pad",
  ) as Extract<PcbPlatedHole, { shape: "circular_hole_with_rect_pad" }>
  expect(rectHole).toBeDefined()
  expect(rectHole.x).toBeCloseTo(-2.54, 3)
  expect(rectHole.y).toBeCloseTo(0, 3)
  expect(rectHole.rect_pad_width).toBeCloseTo(1.8, 3)
  expect(rectHole.rect_pad_height).toBeCloseTo(1.8, 3)
  expect(rectHole.hole_diameter).toBeCloseTo(1.0, 3)
  expect(rectHole.layers).toEqual(["top", "bottom"])

  const circleHole = holes.find((h) => h.shape === "circle") as Extract<
    PcbPlatedHole,
    { shape: "circle" }
  >
  expect(circleHole).toBeDefined()
  expect(circleHole.outer_diameter).toBeCloseTo(1.8, 3)
  expect(circleHole.hole_diameter).toBeCloseTo(1.0, 3)

  const ovalHole = holes.find((h) => h.shape === "oval") as Extract<
    PcbPlatedHole,
    { outer_width: number }
  >
  expect(ovalHole).toBeDefined()
  expect(ovalHole.outer_width).toBeCloseTo(2.4, 3)
  expect(ovalHole.outer_height).toBeCloseTo(1.4, 3)
  expect(ovalHole.hole_width).toBeCloseTo(1.4, 3)
  expect(ovalHole.hole_height).toBeCloseTo(0.8, 3)
})

test("convertDsnPcbToCircuitJson preserves circular_hole_with_rect_pad as pcb_plated_hole (not pcb_smtpad)", () => {
  const circuitJson: AnyCircuitElement[] = [
    {
      type: "pcb_board",
      pcb_board_id: "pcb_board_0",
      center: { x: 0, y: 0 },
      width: 20,
      height: 20,
      thickness: 1.6,
      num_layers: 2,
      material: "fr4",
    },
    {
      type: "source_component",
      source_component_id: "source_component_0",
      name: "J1",
      ftype: "simple_pin_header",
      pin_count: 1,
      gender: "male",
    },
    {
      type: "pcb_component",
      pcb_component_id: "pcb_component_0",
      source_component_id: "source_component_0",
      center: { x: 0, y: 0 },
      width: 4,
      height: 4,
      rotation: 0,
      layer: "top",
      obstructs_within_bounds: true,
    },
    {
      type: "pcb_plated_hole",
      pcb_plated_hole_id: "pcb_plated_hole_0",
      pcb_component_id: "pcb_component_0",
      shape: "circular_hole_with_rect_pad",
      hole_shape: "circle",
      pad_shape: "rect",
      x: 0,
      y: 0,
      hole_offset_x: 0,
      hole_offset_y: 0,
      rect_pad_width: 2.0,
      rect_pad_height: 1.6,
      hole_diameter: 1.0,
      layers: ["top", "bottom"],
      port_hints: ["1"],
    },
  ]

  const dsnJson = convertCircuitJsonToDsnJson(circuitJson)
  const roundTripped = convertDsnPcbToCircuitJson(dsnJson)

  const smtPads = roundTripped.filter((e) => e.type === "pcb_smtpad")
  expect(smtPads.length).toBe(0)

  const platedHoles = roundTripped.filter(
    (e) => e.type === "pcb_plated_hole",
  ) as Extract<PcbPlatedHole, { shape: "circular_hole_with_rect_pad" }>[]
  expect(platedHoles.length).toBe(1)
  expect(platedHoles[0].shape).toBe("circular_hole_with_rect_pad")
  expect(platedHoles[0].rect_pad_width).toBeCloseTo(2.0, 3)
  expect(platedHoles[0].rect_pad_height).toBeCloseTo(1.6, 3)
  expect(platedHoles[0].hole_diameter).toBeCloseTo(1.0, 3)
  expect(platedHoles[0].layers).toEqual(["top", "bottom"])
})

test("dsn import: rect shapes on both F.Cu and B.Cu convert to circular_hole_with_rect_pad plated hole", () => {
  const dsnText = `(pcb rect_th.dsn
  (parser
    (string_quote ")
    (host_version "0.0.1")
    (space_in_quoted_tokens on)
    (host_cad "test")
  )
  (resolution um 10)
  (unit um)
  (structure
    (layer F.Cu (type signal) (property (index 0)))
    (layer B.Cu (type signal) (property (index 1)))
    (boundary (rect pcb -10000 -10000 10000 10000))
    (via "Via[0-1]_600:300_um")
    (rule (width 200) (clearance 200))
  )
  (placement
    (component "HDR_1x1"
      (place J1 0 0 front 0)
    )
  )
  (library
    (image "HDR_1x1"
      (pin "RectTH_1700x1700_um" 1 0 0)
    )
    (padstack "RectTH_1700x1700_um"
      (shape (rect F.Cu -850 -850 850 850))
      (shape (rect B.Cu -850 -850 850 850))
      (attach off)
    )
  )
  (network)
  (wiring)
)`

  const dsnJson = parseDsnToDsnJson(dsnText) as DsnPcb
  const elements = convertDsnPcbToCircuitJson(dsnJson)

  const smtPads = elements.filter((e) => e.type === "pcb_smtpad")
  expect(smtPads.length).toBe(0)

  const platedHoles = elements.filter(
    (e) => e.type === "pcb_plated_hole",
  ) as Extract<PcbPlatedHole, { shape: "circular_hole_with_rect_pad" }>[]
  expect(platedHoles.length).toBe(1)
  expect(platedHoles[0].shape).toBe("circular_hole_with_rect_pad")
  expect(platedHoles[0].rect_pad_width).toBeCloseTo(1.7, 3)
  expect(platedHoles[0].rect_pad_height).toBeCloseTo(1.7, 3)
  expect(platedHoles[0].hole_diameter).toBeCloseTo(1.7 * 0.6, 3)
  expect(platedHoles[0].layers).toEqual(["top", "bottom"])
})
