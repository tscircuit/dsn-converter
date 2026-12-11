import { expect, test } from "bun:test"
import type { PcbPort, PcbSmtPad, PcbTrace, PcbVia } from "circuit-json"
import { parseDsnToCircuitJson } from "lib"

const kicadRotatedAndBackDsn = `(pcb "/tmp/kicad-rotated-back.dsn"
  (parser
    (string_quote ")
    (space_in_quoted_tokens on)
    (host_cad "KiCad's Pcbnew")
    (host_version "10.0.8+dfsg-1")
  )
  (resolution um 10)
  (unit um)
  (structure
    (layer F.Cu
      (type signal)
      (property
        (index 0)
      )
    )
    (layer B.Cu
      (type signal)
      (property
        (index 1)
      )
    )
    (boundary
      (path pcb 0  158000 -107000  142000 -107000  142000 -93000  158000 -93000
            158000 -107000)
    )
    (via "Via[0-1]_600:300_um")
    (rule
      (width 200)
      (clearance 200)
      (clearance 50 (type smd_smd))
    )
  )
  (placement
    (component Connector_PinHeader_2.54mm:PinHeader_2x01_P2.54mm_Vertical_SMD
      (place J2 155000 -100000 front 90 (PN OUT))
    )
    (component Connector_PinHeader_2.54mm:PinHeader_2x01_P2.54mm_Vertical_SMD::1
      (place J1 145000 -100000 back 270 (PN IN))
    )
  )
  (library
    (image Connector_PinHeader_2.54mm:PinHeader_2x01_P2.54mm_Vertical_SMD
      (pin Rect[T]Pad_3150.000000x1000.000000_um 1 -2525 0)
      (pin Rect[T]Pad_3150.000000x1000.000000_um 2 2525 0)
    )
    (image Connector_PinHeader_2.54mm:PinHeader_2x01_P2.54mm_Vertical_SMD::1
      (pin Rect[T]Pad_3150.000000x1000.000000_um 1 -2525 0)
      (pin Rect[T]Pad_3150.000000x1000.000000_um 2 2525 0)
    )
    (padstack Rect[T]Pad_3150.000000x1000.000000_um
      (shape (rect F.Cu -1575 -500 1575 500))
      (attach off)
    )
    (padstack "Via[0-1]_600:300_um"
      (shape (circle F.Cu 600))
      (shape (circle B.Cu 600))
      (attach off)
    )
  )
  (network
    (net +3V3
      (pins J2-1 J1-2)
    )
    (net GND
      (pins J2-2 J1-1)
    )
    (class kicad_default +3V3 GND
      (circuit
        (use_via "Via[0-1]_600:300_um")
      )
      (rule
        (width 200)
        (clearance 200)
      )
    )
  )
  (wiring
    (wire (path F.Cu 500  150000 -100000  152525 -102525  155000 -102525)(net +3V3)(type route))
    (wire (path B.Cu 500  150000 -100000  147475 -97475  145000 -97475)(net +3V3)(type route))
    (via "Via[0-1]_600:300_um"  150000 -100000 (net +3V3)(type route))
  )
)`

test("KiCad Specctra DSN rotated and back-side placements align SMT pads and ports with routed traces", () => {
  const elements = parseDsnToCircuitJson(kicadRotatedAndBackDsn)

  const smtPads = elements.filter(
    (el): el is PcbSmtPad => el.type === "pcb_smtpad",
  )
  const pcbPorts = elements.filter(
    (el): el is PcbPort => el.type === "pcb_port",
  )
  const pcbTraces = elements.filter(
    (el): el is PcbTrace => el.type === "pcb_trace",
  )
  const pcbVias = elements.filter((el): el is PcbVia => el.type === "pcb_via")

  expect(smtPads).toHaveLength(4)
  expect(pcbPorts).toHaveLength(4)
  expect(pcbVias).toHaveLength(1)
  expect(pcbVias[0]?.x).toBeCloseTo(150, 4)
  expect(pcbVias[0]?.y).toBeCloseTo(-100, 4)

  const j2Pad1 = smtPads.find((p) => p.pcb_smtpad_id.endsWith("_J2_0"))
  const j2Pad2 = smtPads.find((p) => p.pcb_smtpad_id.endsWith("_J2_1"))
  const j1Pad1 = smtPads.find((p) => p.pcb_smtpad_id.endsWith("_J1_0"))
  const j1Pad2 = smtPads.find((p) => p.pcb_smtpad_id.endsWith("_J1_1"))

  // J2 is placed on front at 90° CCW around (155, -100):
  // pin 1 (-2.525, 0) -> (155, -102.525), 3.15x1.0 pad rotates to 1.0x3.15 on top
  expect(j2Pad1?.shape).toBe("rect")
  if (j2Pad1?.shape === "rect") {
    expect(j2Pad1.layer).toBe("top")
    expect(j2Pad1.x).toBeCloseTo(155, 4)
    expect(j2Pad1.y).toBeCloseTo(-102.525, 4)
    expect(j2Pad1.width).toBeCloseTo(1, 4)
    expect(j2Pad1.height).toBeCloseTo(3.15, 4)
  }

  expect(j2Pad2?.shape).toBe("rect")
  if (j2Pad2?.shape === "rect") {
    expect(j2Pad2.layer).toBe("top")
    expect(j2Pad2.x).toBeCloseTo(155, 4)
    expect(j2Pad2.y).toBeCloseTo(-97.475, 4)
  }

  // J1 is placed on back at 270° CCW around (145, -100):
  // pin 2 (+2.525, 0) mirrors X to (-2.525, 0), rotates 270° CCW to (0, +2.525) -> (145, -97.475) on bottom
  expect(j1Pad2?.shape).toBe("rect")
  if (j1Pad2?.shape === "rect") {
    expect(j1Pad2.layer).toBe("bottom")
    expect(j1Pad2.x).toBeCloseTo(145, 4)
    expect(j1Pad2.y).toBeCloseTo(-97.475, 4)
    expect(j1Pad2.width).toBeCloseTo(1, 4)
    expect(j1Pad2.height).toBeCloseTo(3.15, 4)
  }

  expect(j1Pad1?.shape).toBe("rect")
  if (j1Pad1?.shape === "rect") {
    expect(j1Pad1.layer).toBe("bottom")
    expect(j1Pad1.x).toBeCloseTo(145, 4)
    expect(j1Pad1.y).toBeCloseTo(-102.525, 4)
  }

  // Every pcb_port must match its pad coordinates, layer, and pcb_component_id
  for (const pad of smtPads) {
    const port = pcbPorts.find((p) => p.pcb_port_id === pad.pcb_port_id)
    expect(port).toBeDefined()
    expect(port?.pcb_component_id).toBe(pad.pcb_component_id)
    expect(port?.layers).toEqual([pad.layer])
    if (pad.shape === "rect") {
      expect(port?.x).toBeCloseTo(pad.x, 4)
      expect(port?.y).toBeCloseTo(pad.y, 4)
    }
  }

  // Verify the +3V3 top and bottom traces terminate directly on J2-1 and J1-2
  const topWirePoints = pcbTraces.flatMap((t) =>
    t.route.filter((pt) => pt.route_type === "wire" && pt.layer === "top"),
  )
  const bottomWirePoints = pcbTraces.flatMap((t) =>
    t.route.filter((pt) => pt.route_type === "wire" && pt.layer === "bottom"),
  )

  expect(
    topWirePoints.some(
      (pt) =>
        pt.route_type === "wire" &&
        Math.abs(pt.x - 155) < 1e-4 &&
        Math.abs(pt.y - -102.525) < 1e-4,
    ),
  ).toBe(true)
  expect(
    bottomWirePoints.some(
      (pt) =>
        pt.route_type === "wire" &&
        Math.abs(pt.x - 145) < 1e-4 &&
        Math.abs(pt.y - -97.475) < 1e-4,
    ),
  ).toBe(true)
})

test("non-orthogonal placement rotation emits rotated_rect and transforms asymmetric 2D pin offsets", () => {
  const nonOrthogonalDsn = `(pcb "/tmp/non-orthogonal.dsn"
    (parser (string_quote ") (space_in_quoted_tokens on) (host_cad "KiCad's Pcbnew") (host_version "10.0"))
    (resolution um 10)
    (unit um)
    (structure
      (layer F.Cu (type signal) (property (index 0)))
      (layer B.Cu (type signal) (property (index 1)))
      (boundary (path pcb 0 -10000 -10000 10000 -10000 10000 10000 -10000 10000 -10000 -10000))
      (via "Via[0-1]_600:300_um")
      (rule (width 200) (clearance 200))
    )
    (placement
      (component QFP_TEST
        (place U1 0 0 front 45 (PN IC))
        (place U2 0 0 back 90 (PN IC_BACK))
      )
    )
    (library
      (image QFP_TEST
        (pin RectPad 1 2000 1000)
      )
      (padstack RectPad
        (shape (rect F.Cu -600 -250 600 250))
        (attach off)
      )
    )
    (network)
    (wiring)
  )`

  const elements = parseDsnToCircuitJson(nonOrthogonalDsn)
  const smtPads = elements.filter(
    (el): el is PcbSmtPad => el.type === "pcb_smtpad",
  )

  const u1Pad = smtPads.find((p) => p.pcb_smtpad_id.includes("_U1_"))
  expect(u1Pad?.shape).toBe("rotated_rect")
  if (u1Pad?.shape === "rotated_rect") {
    expect(u1Pad.layer).toBe("top")
    expect(u1Pad.ccw_rotation).toBeCloseTo(45, 4)
    expect(u1Pad.width).toBeCloseTo(1.2, 4)
    expect(u1Pad.height).toBeCloseTo(0.5, 4)
    const invSqrt2 = Math.SQRT1_2
    expect(u1Pad.x).toBeCloseTo((2 - 1) * invSqrt2, 4)
    expect(u1Pad.y).toBeCloseTo((2 + 1) * invSqrt2, 4)
  }

  // U2 on back at 90°: (2000, 1000) mirrors X -> (-2000, 1000), rotates 90° CCW -> (-1000, -2000)
  const u2Pad = smtPads.find((p) => p.pcb_smtpad_id.includes("_U2_"))
  expect(u2Pad?.shape).toBe("rect")
  if (u2Pad?.shape === "rect") {
    expect(u2Pad.layer).toBe("bottom")
    expect(u2Pad.x).toBeCloseTo(-1, 4)
    expect(u2Pad.y).toBeCloseTo(-2, 4)
    expect(u2Pad.width).toBeCloseTo(0.5, 4)
    expect(u2Pad.height).toBeCloseTo(1.2, 4)
  }
})
