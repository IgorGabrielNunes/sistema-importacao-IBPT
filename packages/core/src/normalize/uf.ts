import { UFS } from '../model'

const KNOWN = new Set<string>(UFS)

export function isUf(value: string): boolean {
  return KNOWN.has(value)
}

/** `TabelaIBPTaxRS25.2.A.csv` -> `RS`. Fora desse padrão, só aceita uma sigla isolada e única. */
export function ufFromFileName(name: string): string {
  const official = /IBPTax([A-Z]{2})(?![A-Za-z])/i.exec(name)?.[1]?.toUpperCase()
  if (official && isUf(official)) return official
  const base = name.replace(/\.[^.]+$/, '')
  const found = new Set((base.match(/(?<![A-Za-z])[A-Z]{2}(?![A-Za-z])/g) ?? []).filter(isUf))
  return found.size === 1 ? [...found][0]! : ''
}
