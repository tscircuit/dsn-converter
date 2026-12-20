import { expect, test } from "bun:test"
import { getDsnTraceOperationsWrapper } from "lib/dsn-pcb/circuit-json-to-dsn-json/process-pcb-traces/DsnTraceOperationsWrapper"
import type { DsnPcb, DsnSession } from "lib/dsn-pcb/types"
import { chunks } from "lib/utils/chunks"
import { generateLayerNames, generateLayers } from "lib/utils/generate-layers"

test("generateLayerNames and generateLayers handle 1-layer and non-positive layer counts", () => {
  expect(generateLayerNames(1)).toEqual(["F.Cu"])
  expect(generateLayers(1)).toEqual([
    {
      name: "F.Cu",
      type: "signal",
      property: { index: 0 },
    },
  ])

  expect(generateLayerNames(0)).toEqual([])
  expect(generateLayers(0)).toEqual([])
  expect(generateLayerNames(-2)).toEqual([])
  expect(generateLayers(Number.NaN)).toEqual([])

  expect(generateLayerNames(2)).toEqual(["F.Cu", "B.Cu"])
  expect(generateLayerNames(4)).toEqual(["F.Cu", "In1.Cu", "In2.Cu", "B.Cu"])
  expect(generateLayers(4).map((layer) => layer.property.index)).toEqual([
    0, 1, 2, 3,
  ])
})

test("chunks rejects non-positive and non-integer chunk sizes", () => {
  expect(chunks([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
  expect(() => chunks([], 0)).toThrow(RangeError)
  expect(() => chunks([1, 2, 3], 0)).toThrow(RangeError)
  expect(() => chunks([1, 2, 3], -1)).toThrow(RangeError)
  expect(() => chunks([1, 2, 3], 1.5)).toThrow(RangeError)
  expect(() => chunks([1, 2, 3], Number.NaN)).toThrow(RangeError)
})

test("getDsnTraceOperationsWrapper.getNextNetId avoids colliding with existing net names", () => {
  const pcb = {
    is_dsn_pcb: true,
    network: {
      nets: [{ name: "Net-2", pins: [] }],
    },
    wiring: { wires: [] },
    structure: {
      layers: [],
      boundary: { path: { layer: "pcb", width: 0, coordinates: [] } },
      via: "",
      rules: { rules: [] },
    },
    library: { images: [], padstacks: [] },
  } as unknown as DsnPcb

  const pcbWrapper = getDsnTraceOperationsWrapper(pcb)
  expect(pcbWrapper.getNextNetId()).toBe("Net-3")

  const session = {
    is_dsn_session: true,
    routes: {
      network_out: {
        nets: [{ name: "Net-2", wires: [] }],
      },
      library_out: { images: [], padstacks: [] },
    },
  } as unknown as DsnSession

  const sessionWrapper = getDsnTraceOperationsWrapper(session)
  expect(sessionWrapper.getNextNetId()).toBe("Net-3")
})
