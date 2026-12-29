import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import Papa from 'papaparse'
import { describe, expect, it } from 'vitest'
import { Batch, erpProfile, FIELDS } from '../src'
import { decodeText } from '../src/parse/csv'
import { compareCsv } from './compare'

const SAMPLES = join(import.meta.dirname, '../../../samples')
const list = (dir: string, pattern: RegExp) =>
  existsSync(join(SAMPLES, dir))
    ? readdirSync(join(SAMPLES, dir)).filter((f) => pattern.test(f))
    : []
const read = (dir: string, name: string) => new Uint8Array(readFileSync(join(SAMPLES, dir, name)))

const inputs = list('input', /^(?!Cartaz).*\.(csv|xlsx?)$/i)
const official = list('input', /^TabelaIBPTax.*\.csv$/i)
const expected = list('expected', /\.(erp|sql)$/i)

function load(names: string[]): Batch {
  const batch = new Batch('2026-01-01')
  for (const name of names) batch.addFile(name, read('input', name))
  batch.refresh()
  return batch
}

/** Remonta o CSV publicado pelo IBPT (layout da 26.2.D) a partir do que foi lido. */
function officialCsv(batch: Batch, eol: string): string {
  const fields = FIELDS.filter((field) => field !== 'uf')
  const lines = batch.rows({}, 0, Infinity).rows.map(({ values }) =>
    fields
      .map((field) => {
        const value = values[field]!
        if (field === 'descricao') return `"${value.replaceAll('"', '""')}"`
        return field.startsWith('vigencia') ? value.split('-').reverse().join('/') : value
      })
      .join(';'),
  )
  const header = fields.map((field) => field.toLowerCase()).join(';')
  return [header, ...lines, ''].join(eol)
}

/** Valores dos INSERTs em CSV. Ignora o que não muda o dado gravado: espaços e casas a mais. */
function insertsToCsv(text: string): string {
  const rows = text.split(/\r?\n/).flatMap((line) => {
    const match = /^\s*insert\s+into\s+\S+\s*\((.*?)\)\s*values\s*\((.*)\);\s*$/i.exec(line)
    if (!match) return []
    const values = [...match[2]!.matchAll(/'((?:[^']|'')*)'/g)].map((m) => m[1]!.trim())
    return [values.map((v) => (/^\d+\.\d+$/.test(v) ? Number(v).toFixed(4) : v))]
  })
  return Papa.unparse([erpProfile.columns.map(([name]) => name), ...rows])
}

describe('comparador', () => {
  const base = 'k,v\n1,a\n2,b\n'
  it('ignora a ordem e aponta linha e coluna', () => {
    expect(compareCsv('k,v\n2,b\n1,a\n', base, ['k'])).toEqual([])
    expect(compareCsv('k,v\n1,a\n2,x\n', base, ['k'])).toEqual([
      'Linha 3 do esperado (2), coluna v: gerado "x", esperado "b".',
    ])
    expect(compareCsv('k,v\n1,a\n', base, ['k'])[0]).toContain('não foi gerada')
    expect(compareCsv(`${base}3,c\n`, base, ['k'])[0]).toContain('a mais')
    expect(compareCsv('v,k\n', base, ['k'])[0]).toContain('Cabeçalho')
  })
})

describe('amostras reais', () => {
  it.skipIf(official.length === 0)(
    `ida e volta sem perda no layout oficial (${official.length || 'PULADO: sem samples/input'})`,
    () => {
      for (const name of official) {
        const source = read('input', name)
        const eol = source.includes(13) ? '\r\n' : '\n'
        const same = officialCsv(load([name]), eol) === decodeText(source)
        expect(same, `${name} mudou na ida e volta`).toBe(true)
      }
    },
  )

  it.skipIf(inputs.length === 0 || expected.length === 0)(
    'equivalência com o .erp gerado hoje' +
      (expected.length === 0 ? ' (PULADO: sem samples/expected)' : ''),
    () => {
      const actual = decodeText(load(inputs).export('arquivo', 'x.erp').bytes)
      const reference = expected.map((name) => decodeText(read('expected', name))).join('\n')
      const key = ['e146ClassifFiscal', 'e146Tipo', 'e146UF']
      expect(compareCsv(insertsToCsv(actual), insertsToCsv(reference), key)).toEqual([])
    },
  )
})
