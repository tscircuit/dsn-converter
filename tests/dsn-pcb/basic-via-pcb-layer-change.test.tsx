import { expect, test } from "bun:test"
import { Circuit } from "@tscircuit/core"
import { su } from "@tscircuit/soup-util"
import type { AnyCircuitElement } from "circuit-json"
import { convertCircuitJsonToPcbSvg } from "circuit-to-svg"
import {
  type DsnPcb,
  convertCircuitJsonToDsnString,
  convertDsnPcbToCircuitJson,
  parseDsnToDsnJson,
} from "lib"
import looksSame from "looks-same"
import { getTestDebugUtils } from "tests/fixtures/get-test-debug-utils"

test("basic-via-pcb-layer-change", async () => {
  const { writeDebugFile, getDebugFilePath } = getTestDebugUtils(
    import.meta.path,
  )

  const circuit = new Circuit()

  circuit.add(
    <board width="6mm" height="6mm">
      <resistor name="R1" footprint="0402" resistance="1k" pcbX={-2} />
      <resistor
        name="R2"
        footprint="0402"
        resistance="1k"
        layer="bottom"
        pcbX={2}
        pcbRotation="90deg"
      />
      <trace from=".R1 .pin1" to=".R2 .pin1" />
    </board>,
  )

  await circuit.renderUntilSettled()

  const circuitJsonBefore = circuit.getCircuitJson() as AnyCircuitElement[]

  const dsnFile = convertCircuitJsonToDsnString(circuitJsonBefore)

  const dsnJson = parseDsnToDsnJson(dsnFile) as DsnPcb

  const circuitJsonAfter = convertDsnPcbToCircuitJson(dsnJson)

  // DSN represents board, copper pads/holes, traces, and vias (not silkscreen)
  const dsnRepresentedTypes = new Set([
    "pcb_board",
    "pcb_smtpad",
    "pcb_plated_hole",
    "pcb_trace",
    "pcb_via",
  ])
  const svgBefore = convertCircuitJsonToPcbSvg(
    circuitJsonBefore.filter((el) => dsnRepresentedTypes.has(el.type)),
  )
  const svgAfter = convertCircuitJsonToPcbSvg(circuitJsonAfter)

  writeDebugFile("circuit.before.svg", svgBefore)
  writeDebugFile("circuit.before.json", JSON.stringify(circuitJsonBefore))

  writeDebugFile("circuit.after.svg", svgAfter)
  writeDebugFile("circuit.after.json", JSON.stringify(circuitJsonAfter))

  const looksSameResult = await looksSame(
    getDebugFilePath("circuit.before.svg"),
    getDebugFilePath("circuit.after.svg"),
  )

  const beforeSmtPads = su(circuitJsonBefore).pcb_smtpad.list()
  const afterSmtPads = su(circuitJsonAfter).pcb_smtpad.list()

  expect(
    afterSmtPads.map((p) => p.layer).filter((l) => l === "bottom"),
  ).toHaveLength(
    beforeSmtPads.map((p) => p.layer).filter((l) => l === "bottom").length,
  )

  const beforeVias = su(circuitJsonBefore).pcb_via.list()
  const afterVias = su(circuitJsonAfter).pcb_via.list()
  expect(beforeVias.length).toBeGreaterThan(0)
  expect(afterVias).toHaveLength(beforeVias.length)
  expect(afterVias[0].x).toBeCloseTo(beforeVias[0].x, 3)
  expect(afterVias[0].y).toBeCloseTo(beforeVias[0].y, 3)
  expect(afterVias[0].layers).toEqual(["top", "bottom"])

  const afterTraces = su(circuitJsonAfter).pcb_trace.list()
  const afterTraceLayers = new Set(
    afterTraces.flatMap((t) =>
      t.route.filter((pt) => pt.route_type === "wire").map((pt) => pt.layer),
    ),
  )
  expect(afterTraceLayers.has("top")).toBe(true)
  expect(afterTraceLayers.has("bottom")).toBe(true)

  expect(looksSameResult.equal).toBe(true)
})
