import { FIELD_DEFS, type Columns } from '../model'
import type { ExportProfile, ProfileColumn } from './profile'

function serializer(column: ProfileColumn, profile: ExportProfile): (value: string) => string {
  const { type } = FIELD_DEFS[column.field]
  const special = (value: string) =>
    value.includes(profile.delimiter) || /["\r\n]/.test(value) || value === profile.nullValue
  return (value) => {
    if (value === '') return profile.nullValue
    let text = value
    if (type === 'data' && profile.date === 'DD/MM/YYYY')
      text = value.split('-').reverse().join('/')
    if (type === 'decimal' && profile.decimal === ',') text = value.replace('.', ',')
    return column.quoted || special(text) ? `"${text.replaceAll('"', '""')}"` : text
  }
}

export function csvHeader(profile: ExportProfile): string {
  if (!profile.includeHeader) return ''
  return profile.columns.map((c) => c.header).join(profile.delimiter) + profile.eol
}

/** Serializa as linhas indicadas, sem cabeçalho. */
export function csvRows(columns: Columns, rows: Iterable<number>, profile: ExportProfile): string {
  const sources = profile.columns.map((c) => ({
    values: columns[c.field]!,
    serialize: serializer(c, profile),
  }))
  const out: string[] = []
  for (const row of rows) {
    out.push(sources.map((s) => s.serialize(s.values[row]!)).join(profile.delimiter))
  }
  return out.length === 0 ? '' : out.join(profile.eol) + profile.eol
}

let cp1252: Map<string, number> | undefined

function encodeCp1252(text: string): Uint8Array<ArrayBuffer> {
  if (!cp1252) {
    const chars = new TextDecoder('windows-1252').decode(
      Uint8Array.from({ length: 256 }, (_, i) => i),
    )
    cp1252 = new Map([...chars].map((char, byte) => [char, byte]))
  }
  const bytes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) {
    const byte = cp1252.get(text[i]!)
    if (byte === undefined) {
      const char = String.fromCodePoint(text.codePointAt(i)!)
      throw new Error(
        `O caractere "${char}" não existe em Windows-1252. Use UTF-8 no perfil de saída.`,
      )
    }
    bytes[i] = byte
  }
  return bytes
}

export function encodeCsv(text: string, profile: ExportProfile): Uint8Array<ArrayBuffer> {
  if (profile.encoding === 'windows-1252') return encodeCp1252(text)
  return new TextEncoder().encode(profile.bom ? `\ufeff${text}` : text)
}
