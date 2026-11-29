import { su } from "@tscircuit/soup-util"
import { expect, test } from "bun:test"
import { convertCircuitJsonToDsnJson, convertDsnJsonToCircuitJson } from "lib"

test("preserves inner copper layers and unique pcb_trace_ids across multi-segment DSN nets", () => {
  const dsnJson = convertCircuitJsonToDsnJson([
    {
      type: "pcb_board",
      pcb_board_id: "b1",
      center: { x: 0, y: 0 },
      width: 20,
      height: 20,
      thickness: 1.6,
      material: "fr4",
      num_layers: 4,
    },
    {
      type: "source_trace",
      source_trace_id: "GND",
      connected_source_port_ids: [],
      connected_source_net_ids: [],
    },
    {
      type: "pcb_trace",
      pcb_trace_id: "pt1",
      source_trace_id: "GND",
      route: [
        { route_type: "wire", x: 0, y: 0, width: 0.2, layer: "inner1" },
        { route_type: "wire", x: 5, y: 0, width: 0.2, layer: "inner1" },
      ],
    },
    {
      type: "pcb_trace",
      pcb_trace_id: "pt2",
      source_trace_id: "GND",
      route: [
        { route_type: "wire", x: 0, y: 2, width: 0.2, layer: "inner2" },
        { route_type: "wire", x: 5, y: 2, width: 0.2, layer: "inner2" },
      ],
    },
  ])

  const pcbTraces = su(convertDsnJsonToCircuitJson(dsnJson)).pcb_trace.list()
  expect(pcbTraces).toHaveLength(2)
  expect(new Set(pcbTraces.map((tr) => tr.pcb_trace_id)).size).toBe(2)
  expect(
    pcbTraces.map((tr) =>
      tr.route.map((pt) => ("layer" in pt ? pt.layer : null)),
    ),
  ).toEqual([
    ["inner1", "inner1"],
    ["inner2", "inner2"],
  ])
})
