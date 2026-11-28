export function formatDsnRefdes({
  componentName,
  sourceComponentId,
  pcbComponentId,
}: {
  componentName: string
  sourceComponentId?: string
  pcbComponentId: string
}): string {
  const idSuffix = sourceComponentId || pcbComponentId
  if (
    idSuffix &&
    componentName !== idSuffix &&
    !componentName.endsWith(`_${idSuffix}`)
  ) {
    return `${componentName}_${idSuffix}`
  }
  return componentName
}
