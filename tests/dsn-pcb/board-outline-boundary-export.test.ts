import { expect, test } from "bun:test"
import type { AnyCircuitElement } from "circuit-json"
import { convertCircuitJsonToDsnJson, convertCircuitJsonToDsnString } from "lib"

test("exports pcb_board.outline polygon as a closed DSN boundary path in micrometers", () => {
  const circuitJson: AnyCircuitElement[] = [
    {
      type: "pcb_board",
      pcb_board_id: "board_l_shape",
      center: { x: 10, y: 10 },
      thickness: 1.6,
      num_layers: 2,
      material: "fr4",
      outline: [
        { x: 0, y: 0 },
        { x: 20, y: 0 },
        { x: 20, y: 10 },
        { x: 10, y: 10 },
        { x: 10, y: 20 },
        { x: 0, y: 20 },
      ],
    },
  ]

  const dsnJson = convertCircuitJsonToDsnJson(circuitJson)
  expect(dsnJson.structure.boundary.path.coordinates).toEqual([
    0, 0, 20000, 0, 20000, 10000, 10000, 10000, 10000, 20000, 0, 20000, 0, 0,
  ])

  const dsnString = convertCircuitJsonToDsnString(circuitJson)
  expect(dsnString).toContain(
    "(path pcb 0  0 0 20000 0 20000 10000 10000 10000 10000 20000 0 20000 0 0)",
  )
})
