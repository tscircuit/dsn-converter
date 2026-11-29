import type {
  AnyCircuitElement,
  PcbTrace,
  PcbTraceRoutePointWire,
} from "circuit-json"
import Debug from "debug"
import { type Matrix, applyToPoint } from "transformation-matrix"
import type { Network, Wiring } from "../../types"
import { convertPolylinePathToPcbTraces } from "./convert-polyline-path-to-pcb-traces"
import { convertWiringPathToPcbTraces } from "./convert-wiring-path-to-pcb-traces"
import { convertWiringViaToPcbVias } from "./convert-wiring-via-to-pcb-vias"

const debug = Debug("dsn-converter:convertWiresToPcbTraces")

export function convertWiresToPcbTraces(
  wiring: Wiring,
  network: Network,
  transformUmToMm: Matrix,
  fromSessionSpace?: boolean,
): AnyCircuitElement[] {
  type DsnNetName = string
  const tracesAndVias: AnyCircuitElement[] = []
  const processedNets = new Set<string>()
  const wireCountByNet = new Map<DsnNetName, number>()

  wiring.wires?.forEach((wire) => {
    debug("WIRE\n----\n", wire)
    const netName = wire.net
    if (!netName) return

    if (wire.type === "shove_fixed") {
      return
    }
    if (processedNets.has(netName)) {
      debug(
        `Already processed wire for net "${netName}" but got another (hopefully not a duplicate wire!)`,
      )
    }
    processedNets.add(netName)

    if (wire.type === "via") {
      debug("wire is actually a via!")
      tracesAndVias.push(
        ...convertWiringViaToPcbVias({ wire, transformUmToMm, netName }),
      )
      return
    }

    if ("polyline_path" in wire) {
      tracesAndVias.push(
        ...convertPolylinePathToPcbTraces({
          wire,
          transformUmToMm,
          netName,
          fromSessionSpace,
        }),
      )
      return
    }

    if ("path" in wire) {
      const segmentIndex = wireCountByNet.get(netName) ?? 0
      wireCountByNet.set(netName, segmentIndex + 1)
      for (const element of convertWiringPathToPcbTraces({
        wire,
        transformUmToMm,
        netName,
        fromSessionSpace,
      })) {
        if (element.type === "pcb_trace" && segmentIndex > 0) {
          element.pcb_trace_id = `${element.pcb_trace_id}_${segmentIndex}`
        }
        if (element.type === "source_trace" && segmentIndex > 0) continue
        tracesAndVias.push(element)
      }
      return
    }
  })

  return tracesAndVias
}
