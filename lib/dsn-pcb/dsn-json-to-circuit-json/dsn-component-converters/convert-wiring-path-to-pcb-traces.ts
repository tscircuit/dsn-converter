import type {
  AnyCircuitElement,
  LayerRef,
  PcbTrace,
  PcbTraceRoutePointWire,
  SourceTrace,
} from "circuit-json"
import Debug from "debug"
import { type Matrix, applyToPoint } from "transformation-matrix"
import { getTraceLength } from "../../../utils/get-trace-length"
import type { Wiring } from "../../types"

const debug = Debug("dsn-converter:convertWiringPathToPcbTraces")

export const convertWiringPathToPcbTraces = ({
  wire,
  transformUmToMm,
  netName,
  fromSessionSpace = true,
}: {
  wire: Wiring["wires"][number]
  transformUmToMm: Matrix
  netName: string
  fromSessionSpace?: boolean
}): Array<PcbTrace | SourceTrace> => {
  const coordinates = wire.path!.coordinates
  // Convert coordinates to circuit space using the transformation matrix
  const points: Array<{ x: number; y: number }> = []
  for (let i = 0; i < coordinates.length; i += 2) {
    const x = coordinates[i]
    const y = coordinates[i + 1]

    if (x !== undefined && y !== undefined) {
      const circuitPoint = applyToPoint(transformUmToMm, { x, y })
      // Hot fix for points that are too far away
      //   if (Math.abs(circuitPoint.x) > 100 || Math.abs(circuitPoint.y) > 100) continue;
      points.push(circuitPoint)
    }
  }

  if (points.length >= 2) {
    const routePoints = points.map((point) => ({
      route_type: "wire" as const,
      x: Number(point.x.toFixed(4)),
      y: Number(point.y.toFixed(4)),
      width: fromSessionSpace
        ? wire.path!.width / 10000 // session space to circuit space
        : wire.path!.width / 1000, // dsn space to circuit space
      layer: (wire.path!.layer.includes("F.") || wire.path!.layer === "top"
        ? "top"
        : /^In(\d+)/i.test(wire.path!.layer)
          ? `inner${wire.path!.layer.match(/^In(\d+)/i)![1]}`
          : /^inner\d+$/i.test(wire.path!.layer)
            ? wire.path!.layer.toLowerCase()
            : "bottom") as LayerRef,
    }))

    const pcbTrace: PcbTrace = {
      type: "pcb_trace",
      pcb_trace_id: `pcb_trace_${netName}`,
      source_trace_id: netName.split("-")[0],
      route: routePoints as PcbTraceRoutePointWire[],
      trace_length: getTraceLength(routePoints),
    }

    const sourceTrace: SourceTrace = {
      type: "source_trace",
      source_trace_id: netName.split("--")[0],
      connected_source_net_ids: [],
      connected_source_port_ids: netName.split("--").slice(1),
    }
    return [pcbTrace, sourceTrace]
  }

  return []
}
