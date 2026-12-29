import type { Cell } from '../parse/table'

export interface ParsedDecimal {
  value: string
  /** Verdadeiro quando o valor trazia ruído de ponto flutuante, que foi eliminado. */
  denoised: boolean
}

const MIN_DECIMALS = 2
/** Mais casas do que isto só aparecem por imprecisão de ponto flutuante. */
const NOISE_DECIMALS = 8

function toText(cell: Cell): string {
  if (typeof cell !== 'number') return typeof cell === 'string' ? cell.trim() : ''
  const text = String(cell)
  return text.includes('e') ? cell.toFixed(20).replace(/0+$/, '0') : text
}

/**
 * Converte para texto com ponto e pelo menos duas casas. Não arredonda valores legítimos:
 * `13.455` continua com três casas. Devolve `null` se não for um decimal sem sinal.
 */
export function parseDecimal(cell: Cell): ParsedDecimal | null {
  const match = /^(\d+)(?:[.,](\d+))?$/.exec(toText(cell))
  if (!match) return null
  let integer = match[1]!
  let decimals = match[2] ?? ''
  let denoised = false
  if (decimals.length > NOISE_DECIMALS) {
    const exact = Number(`${integer}.${decimals}`)
    const rounded = exact.toFixed(4)
    if (Math.abs(exact - Number(rounded)) > 1e-9) return null
    ;[integer, decimals] = rounded.split('.') as [string, string]
    denoised = true
  }
  integer = integer.replace(/^0+(?=\d)/, '')
  decimals = decimals.replace(/0+$/, '').padEnd(MIN_DECIMALS, '0')
  return { value: `${integer}.${decimals}`, denoised }
}

export function isDecimal(value: string): boolean {
  return /^\d+\.\d{2,}$/.test(value)
}
