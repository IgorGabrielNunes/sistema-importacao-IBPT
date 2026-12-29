import Papa from 'papaparse'
import { findHeader } from './header'
import type { RawTable } from './table'

const DELIMITERS = [';', ',', '\t', '|']

/** UTF-8 estrito; se houver byte inválido, o arquivo é tratado como Windows-1252. */
export function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

/** Escolhe o separador que mais reconhece colunas do cabeçalho. */
function detectDelimiter(text: string): string {
  let best = { delimiter: ';', score: -1, width: 0 }
  for (const delimiter of DELIMITERS) {
    const { data } = Papa.parse<string[]>(text, { delimiter, preview: 30 })
    const score = findHeader(data)?.score ?? 0
    const width = Math.max(0, ...data.map((row) => row.length))
    if (score > best.score || (score === best.score && width > best.width)) {
      best = { delimiter, score, width }
    }
  }
  return best.delimiter
}

export function parseCsv(bytes: Uint8Array): RawTable {
  const text = decodeText(bytes)
  const { data, errors } = Papa.parse<string[]>(text, { delimiter: detectDelimiter(text) })

  // A quebra de linha no fim do arquivo gera um último registro vazio, que não é uma linha.
  const last = data.at(-1)
  if (last && last.length === 1 && last[0] === '') data.pop()

  // Um campo entre aspas pode ocupar várias linhas do arquivo.
  const lines: number[] = new Array(data.length)
  let line = 1
  for (let i = 0; i < data.length; i++) {
    lines[i] = line
    line++
    for (const cell of data[i]!) {
      for (let at = cell.indexOf('\n'); at >= 0; at = cell.indexOf('\n', at + 1)) line++
    }
  }

  return {
    rows: data,
    lines,
    date1904: false,
    sheet: null,
    otherSheets: [],
    malformed: errors
      .filter((error) => error.type === 'Quotes')
      .map((error) => ({
        line: lines[Math.min(error.row ?? 0, lines.length - 1)] ?? 1,
        message: 'Aspas sem fechamento ou fora do lugar.',
      })),
  }
}
