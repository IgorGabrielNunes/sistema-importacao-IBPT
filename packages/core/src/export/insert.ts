import type { Columns } from '../model'
import { erpProfile } from './profile'

export interface RowRef {
  columns: Columns
  row: number
}

const quote = (value: string) => `'${value.replaceAll("'", "''")}'`

/** Um INSERT por linha: o ERP não aceita o comando quebrado em duas. */
export function insertStatements(rows: RowRef[]): string {
  const names = erpProfile.columns.map(([name]) => name).join(',')
  const start = `insert into ${erpProfile.table} (${names}) values (`
  let text = ''
  for (const { columns, row } of rows) {
    const values = erpProfile.columns.map(([, field]) => {
      const value = columns[field]![row]!
      return quote(field === 'tipo' ? erpProfile.tipos[value]! : value)
    })
    text += `${start}${values.join(',')});${erpProfile.eol}`
  }
  return text
}
