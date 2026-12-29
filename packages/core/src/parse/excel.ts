import * as XLSX from 'xlsx'
import { findHeader } from './header'
import type { Cell, RawTable } from './table'

const ZIP_MAGIC = [0x50, 0x4b]
const OLE_MAGIC = [0xd0, 0xcf]

/** O Cartaz do IBPT é material para impressão: não tem vigência e traz alíquotas x100. */
export function isCartaz(sheetNames: string[]): boolean {
  return sheetNames.includes('Cartaz IBPT') && sheetNames.includes('dados')
}

function assertExcel(bytes: Uint8Array): void {
  const matches = (magic: number[]) => magic.every((byte, i) => bytes[i] === byte)
  // Sem esta checagem o SheetJS aceitaria qualquer texto como se fosse uma planilha.
  if (!matches(ZIP_MAGIC) && !matches(OLE_MAGIC)) {
    throw new Error('O conteúdo não é de uma planilha Excel válida.')
  }
}

export function readSheetNames(bytes: Uint8Array): string[] {
  assertExcel(bytes)
  return XLSX.read(bytes, { bookSheets: true }).SheetNames
}

function sheetRows(sheet: XLSX.WorkSheet | undefined): { rows: Cell[][]; firstLine: number } {
  if (!sheet?.['!ref']) return { rows: [], firstLine: 1 }
  return {
    // raw: datas chegam como serial, sem passar por Date nem por fuso horário.
    rows: XLSX.utils.sheet_to_json<Cell[]>(sheet, {
      header: 1,
      raw: true,
      defval: '',
      blankrows: true,
    }),
    firstLine: XLSX.utils.decode_range(sheet['!ref']).s.r + 1,
  }
}

/** Lê a aba cujo cabeçalho tem mais colunas conhecidas. */
export function parseExcel(bytes: Uint8Array): RawTable {
  assertExcel(bytes)
  const workbook = XLSX.read(bytes, { dense: true, cellFormula: false, cellHTML: false })
  let best = { name: '', score: -1, rows: [] as Cell[][], firstLine: 1 }
  for (const name of workbook.SheetNames) {
    const { rows, firstLine } = sheetRows(workbook.Sheets[name])
    const score = findHeader(rows)?.score ?? -1
    if (score > best.score) best = { name, score, rows, firstLine }
  }
  return {
    rows: best.rows,
    lines: best.rows.map((_, i) => best.firstLine + i),
    date1904: workbook.Workbook?.WBProps?.date1904 ?? false,
    sheet: best.name || (workbook.SheetNames[0] ?? null),
    otherSheets: workbook.SheetNames.filter((name) => name !== best.name),
    malformed: [],
  }
}
