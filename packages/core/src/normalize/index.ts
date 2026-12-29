import type { IssueCollector } from '../issues'
import { EXTRA_PREFIX, FIELD_DEFS, FIELDS, columnLabel, type Columns, type Field } from '../model'
import type { Mapping } from '../parse/header'
import { cellText, isBlankRow, type Cell, type RawTable } from '../parse/table'
import { restoreCode, restoreEx } from './code'
import { parseDate } from './date'
import { parseDecimal } from './decimal'

export interface NormalizedFile {
  columns: Columns
  /** Linha original de cada posição das colunas. */
  lines: number[]
}

/** Memoriza por valor: uma tabela tem milhões de células, mas poucos valores distintos. */
function memo<T>(fn: (cell: Cell) => T): (cell: Cell) => T {
  const cache = new Map<Cell, T>()
  return (cell) => {
    let result = cache.get(cell)
    if (result === undefined) {
      result = fn(cell)
      cache.set(cell, result)
    }
    return result
  }
}

/** Nome da coluna extra, único e legível mesmo quando o cabeçalho está vazio ou repetido. */
function extraNames(header: Cell[], used: Set<number>): Map<number, string> {
  const names = new Map<number, string>()
  const taken = new Set<string>()
  header.forEach((cell, index) => {
    if (used.has(index)) return
    const base = cellText(cell).trim() || `Coluna ${index + 1}`
    let name = base
    for (let n = 2; taken.has(name); n++) name = `${base} (${n})`
    taken.add(name)
    names.set(index, name)
  })
  return names
}

/**
 * Converte as linhas brutas para o modelo canônico. Valores que não podem ser convertidos ficam
 * como estavam, e a validação os acusa. Toda correção de conteúdo é registrada em `issues`.
 */
export function normalizeTable(
  table: RawTable,
  headerIndex: number,
  mapping: Mapping,
  fallbackUf: string,
  issues: IssueCollector,
): NormalizedFile {
  const header = table.rows[headerIndex]!
  const width = header.length
  const rows: Cell[][] = []
  const lines: number[] = []
  for (let i = headerIndex + 1; i < table.rows.length; i++) {
    const row = table.rows[i]!
    const line = table.lines[i]!
    if (isBlankRow(row)) {
      issues.add('aviso', 'linha-em-branco', null, '', 'Linha em branco ignorada.', line)
      continue
    }
    if (row.length !== width && (row.length < width || !isBlankRow(row.slice(width)))) {
      const message = `A linha tem ${row.length} colunas e o cabeçalho tem ${width}.`
      issues.add('erro', 'colunas-divergentes', null, String(row.length), message, line)
    }
    rows.push(row)
    lines.push(line)
  }
  for (const { line, message } of table.malformed) {
    issues.add('erro', 'csv-malformado', null, '', message, line)
  }

  const read = (index: number, convert: (cell: Cell, row: number) => string): string[] => {
    const values: string[] = new Array(rows.length)
    for (let i = 0; i < rows.length; i++) values[i] = convert(rows[i]![index], i)
    return values
  }

  const trimmed = (field: Field) => (cell: Cell, i: number) => {
    const text = cellText(cell)
    const value = text.trim()
    if (value !== text) {
      issues.add(
        'aviso',
        'espacos-removidos',
        field,
        text,
        'Espaços nas pontas removidos.',
        lines[i],
      )
    }
    return value
  }

  const date = memo((cell) => parseDate(cell, table.date1904) ?? cellText(cell).trim())
  const decimal = memo(parseDecimal)

  const convertField = (field: Field, index: number): string[] => {
    // A descrição é informativa e pode ter espaços nas pontas no arquivo oficial: não é tocada.
    if (field === 'descricao') return read(index, cellText)
    switch (FIELD_DEFS[field].type) {
      case 'data':
        return read(index, date)
      case 'decimal':
        return read(index, (cell, i) => {
          const parsed = decimal(cell)
          if (parsed?.denoised) {
            const message = `Ruído de ponto flutuante eliminado: ${parsed.value}.`
            issues.add('aviso', 'decimal-ajustado', field, cellText(cell), message, lines[i])
          }
          return parsed?.value ?? cellText(cell).trim()
        })
      default:
        return read(index, trimmed(field))
    }
  }

  const columns: Columns = {}
  for (const field of FIELDS) {
    const index = mapping[field]
    if (index !== undefined) {
      columns[field] = convertField(field, index)
    } else {
      columns[field] = new Array<string>(rows.length).fill(field === 'uf' ? fallbackUf : '')
      if (field !== 'uf') {
        const message = `A coluna "${columnLabel(field)}" não existe no arquivo e ficará vazia.`
        issues.add('aviso', 'coluna-ausente', field, '', message)
      }
    }
  }
  if (mapping.uf !== undefined) columns.uf = columns.uf!.map((uf) => uf.toUpperCase())

  restoreZeros(columns, lines, issues)

  for (const [index, name] of extraNames(header, new Set(Object.values(mapping)))) {
    columns[EXTRA_PREFIX + name] = read(index, cellText)
    const message = `Coluna "${name}" não faz parte do layout. Ela é mantida, mas não sai no CSV.`
    issues.add('aviso', 'coluna-desconhecida', EXTRA_PREFIX + name, '', message)
  }
  return { columns, lines }
}

function restoreZeros(columns: Columns, lines: number[], issues: IssueCollector): void {
  const { codigo, ex, tipo } = columns as Record<Field, string[]>
  for (let i = 0; i < codigo.length; i++) {
    const code = codigo[i]!
    const restored = restoreCode(code, tipo[i]!)
    if (restored !== code) {
      const message = `Zero à esquerda restaurado: ${restored}.`
      issues.add('aviso', 'zero-restaurado', 'codigo', code, message, lines[i])
      codigo[i] = restored
    }
    const restoredEx = restoreEx(ex[i]!)
    if (restoredEx !== ex[i]) {
      const message = `Zero à esquerda restaurado: ${restoredEx}.`
      issues.add('aviso', 'zero-restaurado', 'ex', ex[i]!, message, lines[i])
      ex[i] = restoredEx
    }
  }
}
