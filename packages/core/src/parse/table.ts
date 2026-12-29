export type Cell = string | number | boolean | null | undefined

/** Conteúdo bruto de um arquivo, ainda sem interpretação. */
export interface RawTable {
  rows: Cell[][]
  /** Número da linha original (base 1) de cada item de `rows`. */
  lines: number[]
  /** Planilhas do Excel para Mac antigo contam datas a partir de 1904. */
  date1904: boolean
  /** Aba lida, quando for Excel. */
  sheet: string | null
  /** Abas que não foram lidas, para informar ao usuário. */
  otherSheets: string[]
  /** Linhas que o leitor não conseguiu interpretar. */
  malformed: { line: number; message: string }[]
}

export function cellText(cell: Cell): string {
  if (cell === null || cell === undefined) return ''
  return typeof cell === 'string' ? cell : String(cell)
}

export function isBlankRow(row: Cell[]): boolean {
  return row.every((cell) => cellText(cell).trim() === '')
}
