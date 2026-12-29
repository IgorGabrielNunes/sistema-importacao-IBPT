import Papa from 'papaparse'

const MAX_LISTED = 5

/**
 * Compara dois CSVs pela chave, já que a ordem do SELECT não é garantida.
 * Devolve as diferenças; lista vazia significa equivalentes.
 */
export function compareCsv(actual: string, expected: string, keyColumns: string[]): string[] {
  const read = (text: string) => {
    const [header = [], ...rows] = Papa.parse<string[]>(text, { skipEmptyLines: true }).data
    return { header, rows }
  }
  const a = read(actual)
  const e = read(expected)
  if (a.header.join() !== e.header.join()) {
    return [`Cabeçalho: gerado [${a.header.join()}], esperado [${e.header.join()}].`]
  }
  const keyIndexes = keyColumns.map((name) => e.header.indexOf(name))
  if (keyIndexes.includes(-1)) return [`O CSV esperado não tem as colunas ${keyColumns.join()}.`]
  const keyOf = (row: string[]) => keyIndexes.map((i) => row[i]).join('|')

  const differences: string[] = []
  const pending = new Map(a.rows.map((row) => [keyOf(row), row]))
  if (pending.size !== a.rows.length) differences.push('O CSV gerado tem chaves repetidas.')
  e.rows.forEach((row, i) => {
    const key = keyOf(row)
    const found = pending.get(key)
    pending.delete(key)
    if (!found) {
      differences.push(`Linha ${i + 2} do esperado (${key}): não foi gerada.`)
      return
    }
    const column = row.findIndex((value, c) => value !== found[c])
    if (column >= 0) {
      const name = e.header[column]
      differences.push(
        `Linha ${i + 2} do esperado (${key}), coluna ${name}: ` +
          `gerado "${found[column]}", esperado "${row[column]}".`,
      )
    }
  })
  for (const key of pending.keys()) differences.push(`Linha a mais no gerado: ${key}.`)
  const rest = differences.length - MAX_LISTED
  return rest > 0 ? [...differences.slice(0, MAX_LISTED), `... e mais ${rest}.`] : differences
}
