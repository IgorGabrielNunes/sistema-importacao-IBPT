import { describe, expect, it } from 'vitest'
import { HEADER, HOJE, bytes, csv, linha, lote, problemas } from './helpers'

const RS = 'TabelaIBPTaxRS26.1.A.csv'

describe('validação', () => {
  it('não acusa nada em um arquivo correto', () => {
    const batch = lote({
      [RS]: csv(
        {},
        { ex: '01' },
        { codigo: '101011100', tipo: '1' },
        { codigo: '0101', tipo: '2' },
      ),
    })
    expect(problemas(batch)).toEqual({})
  })

  it.each([
    [{ codigo: '' }, 'obrigatorio-vazio'],
    [{ codigo: '101210' }, 'codigo-invalido'],
    [{ codigo: '0101.21' }, 'codigo-invalido'],
    [{ tipo: '7' }, 'tipo-invalido'],
    [{ ex: 'A' }, 'ex-invalido'],
    [{ nacional: 'x' }, 'decimal-invalido'],
    [{ fim: '1/7/2026' }, 'data-invalida'],
    [{ inicio: '01/07/2026' }, 'vigencia-invertida'],
  ])('%j bloqueia com %s', (campos, code) => {
    const batch = lote({ [RS]: csv(campos) })
    expect(problemas(batch)).toEqual({ [code]: 1 })
    expect(batch.refresh().errors).toBe(1)
    expect(() => batch.export('arquivo', 'x.erp')).toThrow('Nenhum arquivo')
  })

  it.each([
    [{ fim: '14/06/2026' }, 'vigencia-vencida'],
    [{ codigo: '1012100' }, 'zero-restaurado'],
    [{ codigo: '101', tipo: '2' }, 'zero-restaurado'],
    [{ codigo: '10101', tipo: '1' }, 'codigo-tamanho'],
    [{ nacional: '1345' }, 'aliquota-alta'],
    [{ nacional: '13.450000000000001' }, 'decimal-ajustado'],
    [{ codigo: ' 01012100' }, 'espacos-removidos'],
  ])('%j só avisa com %s', (campos, code) => {
    const batch = lote({ [RS]: csv(campos) })
    expect(problemas(batch)).toEqual({ [code]: 1 })
    expect(batch.export('arquivo', 'x.erp').exported).toBe(1)
  })

  it('a vigência que termina hoje ainda não venceu', () => {
    expect(problemas(lote({ [RS]: csv({ fim: '15/06/2026' }) }, HOJE))).toEqual({})
  })

  it('acusa chave repetida no mesmo arquivo e entre arquivos da mesma UF', () => {
    const batch = lote({ [RS]: csv({}, {}), 'copia_RS.csv': csv({}), 'outro_SP.csv': csv({}) })
    const { issues } = batch.issues({ code: 'chave-duplicada' }, 0, 10)
    expect(issues.map((i) => [i.fileName, i.lines])).toEqual([
      [RS, [[3, 3]]],
      ['copia_RS.csv', [[2, 2]]],
    ])
    expect(issues[1]!.message).toContain(`linha 2 de ${RS}`)
    expect(problemas(batch)['uf-repetida']).toBe(0)
  })

  it('agrupa o mesmo problema em intervalos de linhas', () => {
    const vencida = { fim: '10/06/2026' }
    const batch = lote({
      [RS]: csv(
        { ...vencida, codigo: '01012100' },
        { ...vencida, codigo: '01012900' },
        { codigo: '01013000' },
        { ...vencida, codigo: '01019000' },
      ),
    })
    const [issue] = batch.issues({ code: 'vigencia-vencida' }, 0, 10).issues
    expect(issue).toMatchObject({ count: 3, value: '2026-06-10' })
    expect(issue!.lines).toEqual([
      [2, 3],
      [5, 5],
    ])
  })

  it('avisa sobre versões diferentes e UFs ausentes no lote', () => {
    const batch = lote({ 'a_RS.csv': csv({}), 'b_SP.csv': csv({ versao: '26.1.B' }) })
    const codes = batch.issues({ severity: 'aviso' }, 0, 10).issues.map((i) => i.code)
    expect(codes).toEqual(['versoes-diferentes', 'uf-ausente'])
  })

  it('mostra linhas em branco ignoradas', () => {
    const conteudo = `${HEADER}\n${linha()}\n\n;;;;;;;;;;;;\n`
    expect(problemas(lote({ [RS]: bytes(conteudo) }))).toEqual({ 'linha-em-branco': 2 })
  })
})
