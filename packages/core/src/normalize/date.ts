import type { Cell } from '../parse/table'

const DAY_MS = 86_400_000
/** 01/01/2000 a 31/12/2099, para não confundir um número qualquer com data. */
const MIN_SERIAL = 36_526
const MAX_SERIAL = 73_050
const OFFSET_1904 = 1_462

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const time = Date.parse(`${value}T00:00:00Z`)
  // Date.parse rejeita ou "corrige" 30/02; a volta para texto confirma que a data existe.
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value
}

function fromSerial(serial: number, date1904: boolean): string | null {
  const days = date1904 ? serial + OFFSET_1904 : serial
  if (!Number.isInteger(days) || days < MIN_SERIAL || days > MAX_SERIAL) return null
  // Conta em UTC do início ao fim: é data civil, o fuso da máquina não participa.
  return new Date(Date.UTC(1899, 11, 30) + days * DAY_MS).toISOString().slice(0, 10)
}

/**
 * Converte para `YYYY-MM-DD`. Devolve `null` se a data for inválida ou ambígua.
 *
 * `1/7/2026` é recusado: sem zero à esquerda, o texto costuma vir de um Excel em inglês,
 * onde significaria 7 de janeiro.
 */
export function parseDate(cell: Cell, date1904 = false): string | null {
  if (typeof cell === 'number') return fromSerial(cell, date1904)
  if (typeof cell !== 'string') return null
  const text = cell.trim()
  if (/^\d{5}$/.test(text)) return fromSerial(Number(text), date1904)
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text)
  const iso = br ? `${br[3]}-${br[2]}-${br[1]}` : text
  return isIsoDate(iso) ? iso : null
}
