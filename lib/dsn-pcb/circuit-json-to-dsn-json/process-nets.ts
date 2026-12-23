import type { AnyCircuitElement, SourceTrace } from "circuit-json"
import type { DsnPcb } from "../types"

export function processNets(circuitElements: AnyCircuitElement[], pcb: DsnPcb) {
  const componentNameMap = new Map<string, string>()

  for (const element of circuitElements) {
    if (element.type === "source_component") {
      componentNameMap.set(element.source_component_id, element.name)
    }
  }

  // Index pcb_ports and source_ports once so the pad loop below stays O(N)
  // instead of re-scanning circuitElements for every pad.
  const pcbPortById = new Map<
    string,
    Extract<AnyCircuitElement, { type: "pcb_port" }>
  >()
  const sourcePortById = new Map<
    string,
    Extract<AnyCircuitElement, { type: "source_port" }>
  >()
  for (const element of circuitElements) {
    if (element.type === "pcb_port" && !pcbPortById.has(element.pcb_port_id)) {
      pcbPortById.set(element.pcb_port_id, element)
    } else if (
      element.type === "source_port" &&
      !sourcePortById.has(element.source_port_id)
    ) {
      sourcePortById.set(element.source_port_id, element)
    }
  }

  const padsBySourcePortId = new Map()

  for (const element of circuitElements) {
    if (
      (element.type === "pcb_smtpad" || element.type === "pcb_plated_hole") &&
      element.pcb_port_id
    ) {
      const pcbPort = pcbPortById.get(element.pcb_port_id)

      if (pcbPort && "source_port_id" in pcbPort) {
        const sourcePort = sourcePortById.get(pcbPort.source_port_id)

        if (sourcePort && "source_component_id" in sourcePort) {
          const componentName =
            componentNameMap.get(sourcePort.source_component_id ?? "") || ""
          const pinNumber = sourcePort.port_hints?.find(
            (hint) => !Number.isNaN(Number(hint)),
          )

          padsBySourcePortId.set(sourcePort.source_port_id, {
            componentName: `${componentName}_${sourcePort.source_component_id}`,
            pinNumber,
            sourcePortId: sourcePort.source_port_id,
          })
        }
      }
    }
  }

  const netMap = new Map<string, Set<string>>()
  const netTraceWidthMap = new Map<string, number>()

  for (const element of circuitElements) {
    if (element.type === "source_trace" && element.connected_source_port_ids) {
      const connectedPorts = element.connected_source_port_ids

      if (connectedPorts.length >= 2) {
        const firstPad = padsBySourcePortId.get(connectedPorts[0])

        if (firstPad) {
          const netName = `Net-(${firstPad.componentName}-Pad${firstPad.pinNumber})`

          if (!netMap.has(netName)) {
            netMap.set(netName, new Set())
          }

          for (const portId of connectedPorts) {
            const padInfo = padsBySourcePortId.get(portId)
            if (padInfo) {
              netMap
                .get(netName)
                ?.add(`${padInfo.componentName}-${padInfo.pinNumber}`)
            }
          }

          // Store trace width if specified
          if ("min_trace_thickness" in element && element.min_trace_thickness) {
            // Convert from mm to μm
            const traceWidthMicrons = element.min_trace_thickness * 1000
            netTraceWidthMap.set(netName, traceWidthMicrons)
          }
        }
      }
    }
  }

  // Index source traces by net and port once so the unconnected-pad and
  // source-net loops don't filter circuitElements per pad/net.
  const sourceTracesByNetId = new Map<string, SourceTrace[]>()
  const sourceNetIdsByPortId = new Map<string, Set<string>>()
  const firstTraceThicknessByNetAndPort = new Map<string, number>()

  for (const element of circuitElements) {
    if (element.type !== "source_trace") continue

    const netIds = element.connected_source_net_ids ?? []
    const portIds = element.connected_source_port_ids ?? []

    for (const netId of new Set(netIds)) {
      const traces = sourceTracesByNetId.get(netId)
      if (traces) {
        traces.push(element)
      } else {
        sourceTracesByNetId.set(netId, [element])
      }
    }

    if (netIds.length === 0 || portIds.length === 0) continue

    const traceWidthMicrons =
      "min_trace_thickness" in element && element.min_trace_thickness
        ? element.min_trace_thickness * 1000
        : undefined
    const uniqueNetIds = new Set(netIds)
    for (const portId of new Set(portIds)) {
      let portNetIds = sourceNetIdsByPortId.get(portId)
      if (!portNetIds) {
        portNetIds = new Set()
        sourceNetIdsByPortId.set(portId, portNetIds)
      }
      for (const netId of uniqueNetIds) {
        portNetIds.add(netId)
        if (traceWidthMicrons !== undefined) {
          const key = `${netId}\0${portId}`
          if (!firstTraceThicknessByNetAndPort.has(key)) {
            firstTraceThicknessByNetAndPort.set(key, traceWidthMicrons)
          }
        }
      }
    }
  }

  // Preserve circuitElements order for picking the first matching source_net
  const sourceNetsById = new Map<string, { name: string; index: number }>()
  let sourceNetIndex = 0
  for (const element of circuitElements) {
    if (element.type !== "source_net") continue
    if (!sourceNetsById.has(element.source_net_id)) {
      sourceNetsById.set(element.source_net_id, {
        name: element.name,
        index: sourceNetIndex,
      })
    }
    sourceNetIndex++
  }

  const connectedPadIdentifiers = new Set<string>()
  for (const connectedPads of netMap.values()) {
    for (const pad of connectedPads) {
      connectedPadIdentifiers.add(String(pad))
    }
  }

  // Only add unconnected nets for pads that aren't part of any existing net
  for (const [sourcePortId, padInfo] of padsBySourcePortId) {
    const rawPadIdentifier = `${padInfo.componentName}-${padInfo.pinNumber}`
    const padIdentifier = `${padInfo.componentName}-${padInfo.pinNumber.replace("pin", "")}`
    const isConnected =
      connectedPadIdentifiers.has(padIdentifier) ||
      connectedPadIdentifiers.has(rawPadIdentifier)

    // Check if the pad is connected to any source net (GND, VCC)
    let isInSourceNet = false
    const connectedNetIds = sourceNetIdsByPortId.get(sourcePortId)
    if (connectedNetIds) {
      let matchedSourceNet:
        | { name: string; netId: string; index: number }
        | undefined
      for (const netId of connectedNetIds) {
        const sourceNet = sourceNetsById.get(netId)
        if (
          sourceNet &&
          (!matchedSourceNet || sourceNet.index < matchedSourceNet.index)
        ) {
          matchedSourceNet = { ...sourceNet, netId }
        }
      }

      if (matchedSourceNet) {
        isInSourceNet = true

        // Store trace width if specified in any of the connected traces
        const traceWidthMicrons = firstTraceThicknessByNetAndPort.get(
          `${matchedSourceNet.netId}\0${sourcePortId}`,
        )
        if (traceWidthMicrons !== undefined) {
          netTraceWidthMap.set(
            `${matchedSourceNet.name}_${matchedSourceNet.netId}`,
            traceWidthMicrons,
          )
        }
      }
    }

    if (!isConnected && !isInSourceNet) {
      const unconnectedNetName = `unconnected-(${padInfo.componentName}-Pad${padInfo.pinNumber.replace("pin", "")})`
      netMap.set(unconnectedNetName, new Set([rawPadIdentifier]))
      connectedPadIdentifiers.add(rawPadIdentifier)
    }
  }

  // Add source nets (GND, VCC, etc.)
  for (const element of circuitElements) {
    if (element.type === "source_net") {
      const netName = `${element.name}_${element.source_net_id}`
      if (!netMap.has(netName)) {
        netMap.set(netName, new Set())
      }
      // Find all traces connected to this net
      const connectedTraces =
        sourceTracesByNetId.get(element.source_net_id) ?? []

      // Add connected ports to the net
      for (const trace of connectedTraces) {
        for (const portId of trace.connected_source_port_ids || []) {
          const padInfo = padsBySourcePortId.get(portId)
          if (padInfo) {
            netMap
              .get(netName)
              ?.add(`${padInfo.componentName}-${padInfo.pinNumber}`)
          }
        }

        // Store trace width if specified
        if (
          "min_trace_thickness" in trace &&
          trace.min_trace_thickness &&
          !netTraceWidthMap.has(netName)
        ) {
          const traceWidthMicrons = trace.min_trace_thickness * 1000
          netTraceWidthMap.set(netName, traceWidthMicrons)
        }
      }
    }
  }

  // Sort nets with source nets first, then connected nets, then unconnected
  const allNets = Array.from(netMap.keys()).sort((a, b) => {
    if (a === "GND") return -1
    if (b === "GND") return 1
    if (a === "VCC") return -1
    if (b === "VCC") return 1
    if (a.startsWith("Net-") && !b.startsWith("Net-")) return -1
    if (!a.startsWith("Net-") && b.startsWith("Net-")) return 1
    return a.localeCompare(b)
  })

  // Create a map of unique trace widths to class names
  const traceWidthClassMap = new Map<number, string>()
  const defaultTraceWidth = 200 // Default width in μm

  // Always include the default class
  traceWidthClassMap.set(defaultTraceWidth, "kicad_default")

  // Create additional classes for each unique trace width
  for (const [netName, traceWidth] of netTraceWidthMap.entries()) {
    if (
      traceWidth !== defaultTraceWidth &&
      !traceWidthClassMap.has(traceWidth)
    ) {
      const className = `trace_width_${traceWidth}um`
      traceWidthClassMap.set(traceWidth, className)

      // Add the new class to pcb.network.classes
      pcb.network.classes.push({
        name: className,
        description: `Trace width ${traceWidth}μm`,
        net_names: [],
        circuit: {
          use_via: "Via[0-1]_600:300_um",
        },
        rule: {
          clearances: [
            {
              value: 200,
              type: "",
            },
          ],
          width: traceWidth,
        },
      })
    }
  }

  // Group nets by trace width class
  const netsByClass = new Map<string, string[]>()

  for (const netName of allNets) {
    const traceWidth = netTraceWidthMap.get(netName) || defaultTraceWidth
    const className = traceWidthClassMap.get(traceWidth) || "kicad_default"

    if (!netsByClass.has(className)) {
      netsByClass.set(className, [])
    }

    netsByClass.get(className)?.push(netName)

    // Add net to pcb.network.nets
    pcb.network.nets.push({
      name: netName,
      pins: Array.from(netMap.get(netName) || []).map((pin) =>
        (pin as string).replace("pin", ""),
      ),
    })
  }

  // Update class net names
  for (const [className, nets] of netsByClass.entries()) {
    const classIndex = pcb.network.classes.findIndex(
      (c) => c.name === className,
    )
    if (classIndex !== -1) {
      pcb.network.classes[classIndex].net_names = nets
    }
  }

  // If a class has no nets, assign it the default net names
  for (const classObj of pcb.network.classes) {
    if (classObj.net_names.length === 0) {
      classObj.net_names = allNets
    }
  }
}
