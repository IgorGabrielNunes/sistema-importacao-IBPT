import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { Batch, type ExportProfile } from '../src'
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
const expected = list('expected', /\.csv$/i)

function load(names: string[], profile?: ExportProfile): Batch {
  const batch = new Batch('2026-01-01', profile)
  for (const name of names) batch.addFile(name, read('input', name))
  batch.refresh()
  return batch
}

/** Layout dos CSVs publicados pelo IBPT, medido na versão 26.2.D. */
function officialProfile(eol: '\n' | '\r\n'): ExportProfile {
  const names = [
    'codigo', 'ex', 'tipo', 'descricao', 'nacionalFederal', 'importadosFederal', 'estadual',
    'municipal', 'vigenciaInicio', 'vigenciaFim', 'chave', 'versao', 'fonte',
  ] as const // prettier-ignore
  return {
    columns: names.map((field) => ({
      field,
      header: field.toLowerCase(),
      quoted: field === 'descricao',
    })),
    includeHeader: true,
    delimiter: ';',
    encoding: 'windows-1252',
    bom: false,
    eol,
    date: 'DD/MM/YYYY',
    decimal: '.',
    nullValue: '',
  }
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
        const files = unzipSync(load([name], officialProfile(eol)).export('zip').bytes)
        const [output] = Object.values(files)
        expect(Buffer.compare(output!, source), `${name} mudou na ida e volta`).toBe(0)
      }
    },
  )

  it.skipIf(inputs.length === 0 || expected.length === 0)(
    'equivalência com o CSV do pgAdmin' +
      (expected.length === 0 ? ' (PULADO: sem samples/expected)' : ''),
    () => {
      const actual = decodeText(load(inputs).export('unico').bytes)
      const reference = expected
        .map((name, i) => {
          const text = decodeText(read('expected', name))
          return i === 0 ? text : text.slice(text.indexOf('\n') + 1)
        })
        .join('')
      expect(compareCsv(actual, reference, ['uf', 'codigo', 'ex', 'tipo'])).toEqual([])
    },
  )
})
