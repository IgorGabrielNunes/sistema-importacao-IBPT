import { FIELD_DEFS, isField, type ColumnId } from '@ibpt/core'

export const number = (value: number) => value.toLocaleString('pt-BR')

export const plural = (value: number, one: string, many: string) =>
  `${number(value)} ${value === 1 ? one : many}`

export const date = (iso: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : iso

export const isDateColumn = (column: ColumnId) =>
  isField(column) && FIELD_DEFS[column].type === 'data'

export const cell = (column: ColumnId, value: string) =>
  isDateColumn(column) ? date(value) : value

/** `[[2, 4], [9, 9]]` -> `2 a 4, 9` */
export function lineRanges(ranges: [number, number][], max = 3): string {
  const shown = ranges
    .slice(0, max)
    .map(([a, b]) => (a === b ? number(a) : `${number(a)} a ${number(b)}`))
  if (ranges.length > max) shown.push('...')
  return shown.join(', ')
}

/** Dia anterior a uma data civil `YYYY-MM-DD`. Em UTC, para o fuso não deslocar o dia. */
export function dayBefore(iso: string): string {
  const day = new Date(`${iso}T00:00:00Z`)
  day.setUTCDate(day.getUTCDate() - 1)
  return day.toISOString().slice(0, 10)
}
