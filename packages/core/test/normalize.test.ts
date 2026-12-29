import { describe, expect, it } from 'vitest'
import { restoreCode, restoreEx } from '../src/normalize/code'
import { isIsoDate, parseDate } from '../src/normalize/date'
import { parseDecimal } from '../src/normalize/decimal'
import { ufFromFileName } from '../src/normalize/uf'

describe('códigos', () => {
  it.each([
    ['1012100', '0', '01012100'],
    ['0', '0', '00000000'],
    ['101', '2', '0101'],
    // Não completa o que não é perda de zero conhecida.
    ['101210', '0', '101210'],
    ['10101110', '1', '10101110'],
    ['1', '2', '1'],
    ['01012100', '0', '01012100'],
  ])('%s do tipo %s vira %s', (code, tipo, expected) => {
    expect(restoreCode(code, tipo)).toBe(expected)
  })

  it('restaura o EX de um dígito e preserva o vazio', () => {
    expect(restoreEx('1')).toBe('01')
    expect(restoreEx('11')).toBe('11')
    expect(restoreEx('')).toBe('')
  })
})

describe('datas', () => {
  it('converte o serial do Excel', () => {
    expect(parseDate(46_376)).toBe('2026-12-20')
    expect(parseDate('46376')).toBe('2026-12-20')
    expect(parseDate(46_376 - 1462, true)).toBe('2026-12-20')
  })

  it('aceita DD/MM/AAAA e AAAA-MM-DD', () => {
    expect(parseDate('20/12/2026')).toBe('2026-12-20')
    expect(parseDate(' 2026-12-20 ')).toBe('2026-12-20')
    expect(parseDate('29/02/2028')).toBe('2028-02-29')
  })

  it.each(['1/7/2026', '12/31/2026', '30/02/2026', '01/07/26', '2026-13-01', '46376.5', '', 'x'])(
    'recusa "%s"',
    (text) => expect(parseDate(text)).toBeNull(),
  )

  it.each(['America/Sao_Paulo', 'Pacific/Kiritimati', 'Pacific/Pago_Pago'])(
    'não desloca o dia em %s',
    (zone) => {
      const original = process.env.TZ
      process.env.TZ = zone
      try {
        expect(parseDate(46_376)).toBe('2026-12-20')
        expect(parseDate('01/01/2026')).toBe('2026-01-01')
        // Meia-noite inexistente: início do horário de verão em São Paulo.
        expect(parseDate('04/11/2018')).toBe('2018-11-04')
      } finally {
        process.env.TZ = original
      }
    },
  )

  it('confere se a data existe', () => {
    expect(isIsoDate('2026-02-29')).toBe(false)
    expect(isIsoDate('2028-02-29')).toBe(true)
  })
})

describe('decimais', () => {
  it.each([
    ['13,45', '13.45'],
    ['13.45', '13.45'],
    [17, '17.00'],
    [17.8, '17.80'],
    ['0', '0.00'],
    ['013.450', '13.45'],
    ['13.455', '13.455'],
  ])('%s vira %s', (input, expected) => {
    expect(parseDecimal(input)).toEqual({ value: expected, denoised: false })
  })

  it('elimina e sinaliza o ruído de ponto flutuante', () => {
    expect(parseDecimal(13.450000000000001)).toEqual({ value: '13.45', denoised: true })
    expect(parseDecimal('17.799999999999997')).toEqual({ value: '17.80', denoised: true })
  })

  it.each(['', 'abc', '-1', '1.234,56', '13,45%', '13.123456789'])('recusa "%s"', (text) => {
    expect(parseDecimal(text)).toBeNull()
  })
})

describe('UF pelo nome do arquivo', () => {
  it.each([
    ['TabelaIBPTaxRS25.2.A.csv', 'RS'],
    ['TabelaIBPTaxSP26.2.D.xlsx', 'SP'],
    ['ibpt_MG_2026.csv', 'MG'],
    ['tabela SP e RJ.csv', ''],
    ['TabelaIBPTaxXX26.csv', ''],
    ['dados.csv', ''],
  ])('%s -> "%s"', (name, uf) => expect(ufFromFileName(name)).toBe(uf))
})
