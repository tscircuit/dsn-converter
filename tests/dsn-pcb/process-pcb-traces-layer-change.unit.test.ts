import { expect, test } from "bun:test"
import type { AnyCircuitElement } from "circuit-json"
import { convertCircuitJsonToDsnJson } from "lib/dsn-pcb/circuit-json-to-dsn-json/convert-circuit-json-to-dsn-json"

test("processPcbTraces starts a new route wire on the target layer after an implicit layer transition", () => {
  const circuitElements: AnyCircuitElement[] = [
    {
      type: "pcb_board",
      pcb_board_id: "board_1",
      center: { x: 0, y: 0 },
      width: 20,
      height: 20,
      num_layers: 2,
      thickness: 1.6,
      material: "fr4",
    },
    {
      type: "source_net",
      source_net_id: "net_vcc",
      name: "VCC",
      member_source_group_ids: [],
    },
    {
      type: "source_trace",
      source_trace_id: "source_trace_1",
      connected_source_net_ids: ["net_vcc"],
      connected_source_port_ids: [],
    },
    {
      type: "pcb_trace",
      pcb_trace_id: "pcb_trace_1",
      source_trace_id: "source_trace_1",
      route: [
        { route_type: "wire", x: 0, y: 0, width: 0.2, layer: "top" },
        { route_type: "wire", x: 5, y: 0, width: 0.2, layer: "top" },
        { route_type: "wire", x: 5, y: 0, width: 0.2, layer: "bottom" },
        { route_type: "wire", x: 10, y: 0, width: 0.2, layer: "bottom" },
      ],
    },
  ]

  const dsnPcb = convertCircuitJsonToDsnJson(circuitElements)

  expect(
    dsnPcb.wiring.wires.map((wire) => [
      wire.type,
      wire.path?.layer,
      wire.path?.coordinates,
    ]),
  ).toEqual([
    ["route", "F.Cu", [0, 0, 5000, 0]],
    ["via", "F.Cu", [5000, 0]],
    ["route", "B.Cu", [5000, 0, 10000, 0]],
  ])
})
