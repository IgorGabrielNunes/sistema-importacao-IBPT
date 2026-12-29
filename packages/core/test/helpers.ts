import * as XLSX from 'xlsx'
import { Batch } from '../src'

export const HOJE = '2026-06-15'

export const HEADER =
  'codigo;ex;tipo;descricao;nacionalfederal;importadosfederal;estadual;municipal;' +
  'vigenciainicio;vigenciafim;chave;versao;fonte'

export interface Linha {
  codigo?: string
  ex?: string
  tipo?: string
  descricao?: string
  nacional?: string
  inicio?: string
  fim?: string
  versao?: string
}

export function linha(l: Linha = {}): string {
  return [
    l.codigo ?? '01012100',
    l.ex ?? '',
    l.tipo ?? '0',
    `"${(l.descricao ?? 'Cavalos').replaceAll('"', '""')}"`,
    l.nacional ?? '13.45',
    '15.45',
    '17.00',
    '0.00',
    l.inicio ?? '01/06/2026',
    l.fim ?? '30/06/2026',
    'ABC123',
    l.versao ?? '26.1.A',
    'IBPT',
  ].join(';')
}

export const bytes = (text: string) => new TextEncoder().encode(text)

export function csv(...linhas: Linha[]): Uint8Array {
  return bytes([HEADER, ...linhas.map(linha), ''].join('\r\n'))
}

export function xlsx(
  sheets: Record<string, unknown[][]>,
  origin = 'A1',
  bookType: 'xlsx' | 'biff8' = 'xlsx',
): Uint8Array {
  const workbook = XLSX.utils.book_new()
  for (const [name, rows] of Object.entries(sheets)) {
    const sheet = XLSX.utils.aoa_to_sheet(rows as unknown[][], { origin } as XLSX.AOA2SheetOpts)
    // O Excel grava só o intervalo usado, que pode não começar em A1.
    const { e } = XLSX.utils.decode_range(sheet['!ref']!)
    sheet['!ref'] = XLSX.utils.encode_range(XLSX.utils.decode_cell(origin), e)
    XLSX.utils.book_append_sheet(workbook, sheet, name)
  }
  return new Uint8Array(XLSX.write(workbook, { type: 'array', bookType }) as ArrayBuffer)
}

export function lote(arquivos: Record<string, Uint8Array>, hoje = HOJE): Batch {
  const batch = new Batch(hoje)
  for (const [nome, conteudo] of Object.entries(arquivos)) batch.addFile(nome, conteudo)
  batch.refresh()
  return batch
}

/** Códigos de problema -> quantidade de linhas, sem os avisos de lote incompleto. */
export function problemas(batch: Batch): Record<string, number> {
  const { issues } = batch.issues({}, 0, 10_000)
  const result: Record<string, number> = {}
  for (const issue of issues) {
    if (issue.code !== 'uf-ausente') result[issue.code] = (result[issue.code] ?? 0) + issue.count
  }
  return result
}

export const texto = (data: Uint8Array) => new TextDecoder().decode(data)
