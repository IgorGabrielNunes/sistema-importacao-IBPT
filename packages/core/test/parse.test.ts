import { describe, expect, it } from 'vitest'
import { decodeText, parseCsv } from '../src/parse/csv'
import { parseExcel } from '../src/parse/excel'
import { findHeader, mapHeader } from '../src/parse/header'
import { HEADER, bytes, csv, linha, lote, problemas, xlsx } from './helpers'

describe('encoding', () => {
  it('usa UTF-8 quando válido e Windows-1252 quando não', () => {
    expect(decodeText(bytes('Açúcar'))).toBe('Açúcar')
    expect(decodeText(Uint8Array.from([0x41, 0xe7, 0xfa, 0x63, 0x61, 0x72]))).toBe('Açúcar')
    expect(decodeText(Uint8Array.from([0x80]))).toBe('€')
  })

  it('remove o BOM', () => {
    expect(decodeText(Uint8Array.from([0xef, 0xbb, 0xbf, 0x61]))).toBe('a')
  })
})

describe('CSV', () => {
  it.each([';', ',', '\t', '|'])('detecta o separador "%s"', (separator) => {
    const text = `${HEADER.replaceAll(';', separator)}\n${linha().replaceAll(';', separator)}\n`
    const { rows } = parseCsv(bytes(text))
    expect(rows).toHaveLength(2)
    expect(rows[1]).toHaveLength(13)
  })

  it('conta as linhas do arquivo mesmo com quebra dentro de aspas', () => {
    const { rows, lines } = parseCsv(csv({ descricao: 'a\nb;"c"' }, {}))
    expect(rows[1]![3]).toBe('a\nb;"c"')
    expect(lines).toEqual([1, 2, 4])
  })

  it('acusa linha com número de colunas diferente em vez de descartá-la', () => {
    const batch = lote({
      'TabelaIBPTaxRS1.csv': bytes(
        `${HEADER}\n${linha()}\n${linha({ codigo: '01012900' })};x\n1;2\n`,
      ),
    })
    expect(problemas(batch)['colunas-divergentes']).toBe(2)
    expect(batch.rows({}, 0, 10).total).toBe(3)
  })

  it('acusa aspas sem fechamento', () => {
    const batch = lote({
      'TabelaIBPTaxRS1.csv': bytes(`${HEADER}\n${linha()}\n01012900;;0;"aberta;1;1;1;1\n`),
    })
    expect(problemas(batch)['csv-malformado']).toBe(1)
  })
})

describe('cabeçalho', () => {
  it('ignora maiúsculas, acentos, espaços e pontuação', () => {
    const mapping = mapHeader(['CÓDIGO', 'E.X.', 'Vigência Início', 'vigencia_fim', 'Outra'])
    expect(mapping).toEqual({ codigo: 0, ex: 1, vigenciaInicio: 2, vigenciaFim: 3 })
  })

  it('acha o cabeçalho abaixo de linhas de título', () => {
    const rows = [['Tabela IBPT'], [], ['Versão', '26.1'], HEADER.split(';'), linha().split(';')]
    expect(findHeader(rows)?.index).toBe(3)
  })

  it('devolve null sem nenhuma linha preenchida', () => {
    expect(findHeader([[], ['']])).toBeNull()
  })
})

describe('Excel', () => {
  const header = HEADER.split(';')
  const row = [
    1012100,
    1,
    0,
    'Cavalos',
    13.45,
    15.45,
    17,
    0,
    46174,
    46203,
    'ABC123',
    '26.1.A',
    'IBPT',
  ]

  it('escolhe a aba certa e preserva o número da linha', () => {
    const table = parseExcel(xlsx({ Capa: [['oi']], Dados: [['Título'], header, row] }, 'B5'))
    expect(table.sheet).toBe('Dados')
    expect(table.otherSheets).toEqual(['Capa'])
    expect(table.lines).toEqual([5, 6, 7])
  })

  it.each([
    ['xlsx', 'xlsx'],
    ['xls', 'biff8'],
  ] as const)('normaliza códigos, EX, datas e decimais numéricos (.%s)', (extension, type) => {
    const file = xlsx({ Dados: [header, row] }, 'A1', type)
    const batch = lote({ [`TabelaIBPTaxRS1.${extension}`]: file })
    const [first] = batch.rows({}, 0, 1).rows
    expect(first!.values).toMatchObject({
      uf: 'RS',
      codigo: '01012100',
      ex: '01',
      nacionalFederal: '13.45',
      estadual: '17.00',
      vigenciaInicio: '2026-06-01',
      vigenciaFim: '2026-06-30',
    })
    expect(problemas(batch)).toEqual({ 'zero-restaurado': 2 })
  })

  it('ignora o Cartaz e diz o motivo', () => {
    const dados = [
      ['codigo', 'tipo', 'nacionalfederal'],
      [1012100, 0, 1345],
    ]
    const { files, rows } = lote({
      'CartazIBPTaxRS1.xlsx': xlsx({ 'Cartaz IBPT': [['x']], dados }),
      'manual.pdf': bytes('%PDF'),
    }).refresh()
    expect(files.map((f) => f.status)).toEqual(['ignorado', 'ignorado'])
    expect(files[0]!.reason).toContain('Cartaz')
    expect(rows).toBe(0)
  })
})
