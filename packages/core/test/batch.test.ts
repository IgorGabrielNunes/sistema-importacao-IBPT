import { unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { defaultFileName, type RuleInput } from '../src'
import { HEADER, bytes, csv, linha, lote, problemas, texto, xlsx } from './helpers'

const doisEstados = () =>
  lote({
    'TabelaIBPTaxRS1.csv': csv({}, { codigo: '0101', tipo: '2', fim: '31/07/2026' }),
    'TabelaIBPTaxSP1.csv': csv({}, { codigo: '01012900' }),
  })

const coluna = (batch: ReturnType<typeof lote>, nome: string) =>
  batch.rows({}, 0, 100).rows.map((row) => row.values[nome])

const linhasSql = (batch: ReturnType<typeof lote>) =>
  texto(batch.export('arquivo', 'x.erp').bytes).trim().split('\r\n')

describe('arquivos', () => {
  it('uma falha não interrompe os demais', () => {
    const { files } = lote({
      'ruim_SP.xlsx': bytes('não é planilha'),
      'vazio_RJ.csv': bytes(''),
      'so_cabecalho_MG.csv': bytes(HEADER),
      'TabelaIBPTaxRS1.csv': csv({}),
    }).refresh()
    expect(files.map((f) => f.status)).toEqual(['falha', 'falha', 'falha', 'pronto'])
    expect(files[3]).toMatchObject({ uf: 'RS', rows: 1, versions: ['26.1.A'] })
    expect(files[3]!.lists).toEqual([
      { versao: '26.1.A', chave: 'ABC123', start: '2026-06-01', end: '2026-06-30', rows: 1 },
    ])
  })

  it('bloqueia sem UF e libera depois da correção', () => {
    const batch = lote({ 'dados.csv': csv({}) })
    expect(problemas(batch)).toEqual({ 'obrigatorio-vazio': 1 })
    batch.setUf('1', 'BA')
    expect(batch.refresh().errors).toBe(0)
    expect(coluna(batch, 'uf')).toEqual(['BA'])
  })

  it('separa por UF um arquivo que já traz a coluna', () => {
    const conteudo = `UF;${HEADER}\nrs;${linha()}\nSP;${linha()}\n`
    const batch = lote({ 'consolidado.csv': bytes(conteudo) })
    expect(batch.refresh().ufs).toEqual(['RS', 'SP'])
    expect(() => batch.setUf('1', 'BA')).toThrow('coluna')
    expect(linhasSql(batch)).toHaveLength(2)
  })

  it('reaproveita o mapeamento manual nos arquivos com o mesmo cabeçalho', () => {
    const outro = HEADER.replace('vigenciafim', 'validade').replace('codigo', 'item')
    const arquivo = bytes(`${outro}\n${linha()}\n`)
    const batch = lote({ 'a_RS.csv': arquivo, 'b_SP.csv': arquivo, 'c_RJ.csv': csv({}) })
    const [primeiro] = batch.refresh().files
    expect(primeiro).toMatchObject({ status: 'mapear', rows: 0 })
    expect(primeiro!.mapping!.missing).toEqual(['codigo', 'vigenciaFim'])
    expect(() => batch.setMapping('1', primeiro!.mapping!.current)).toThrow('obrigatórias')

    batch.setMapping('1', { ...primeiro!.mapping!.current, codigo: 0, vigenciaFim: 9 })
    batch.addFile('d_MG.csv', arquivo)
    expect(batch.refresh().files.map((f) => f.status)).toEqual(Array(4).fill('pronto'))
  })

  it('mantém e informa as colunas desconhecidas', () => {
    const conteudo = `${HEADER};Observação\n${linha()};abc\n`
    const batch = lote({ 'TabelaIBPTaxRS1.csv': bytes(conteudo) })
    expect(batch.refresh().files[0]!.extraColumns).toEqual(['Observação'])
    expect(coluna(batch, 'extra:Observação')).toEqual(['abc'])
    expect(problemas(batch)).toEqual({ 'coluna-desconhecida': 0 })
  })
})

describe('regras de alteração', () => {
  it('altera a vigência final de todos os estados em uma regra', () => {
    const batch = doisEstados()
    const regra = { column: 'vigenciaFim', value: '31/12/2026' }
    expect(batch.previewRule(regra)).toMatchObject({ matched: 4, changed: 4, files: 2 })
    expect(batch.previewRule(regra).sample[0]).toMatchObject({
      before: '2026-06-30',
      after: '2026-12-31',
      line: 2,
    })
    batch.addRule(regra)
    expect(batch.refresh().changedRows).toBe(4)
    expect(coluna(batch, 'vigenciaFim')).toEqual(Array(4).fill('2026-12-31'))
    expect(batch.rows({}, 0, 1).rows[0]!.changed).toEqual({ vigenciaFim: '2026-06-30' })
  })

  it.each<[Omit<RuleInput, 'column' | 'value'>, string[]]>([
    [{ ufs: ['SP'] }, ['30', '31', 'X', 'X']],
    [{ tipos: ['2'] }, ['30', 'X', '30', '30']],
    [{ current: { op: 'igual', value: '31/07/2026' } }, ['30', 'X', '30', '30']],
    [{ current: { op: 'anterior', value: '31/07/2026' } }, ['X', '31', 'X', 'X']],
    [{ current: { op: 'posterior', value: '30/06/2026' } }, ['30', 'X', '30', '30']],
    [{ current: { op: 'vazio' } }, ['30', '31', '30', '30']],
    [{ ufs: ['RS'], tipos: ['0'] }, ['X', '31', '30', '30']],
  ])('filtra por %j', (filtro, esperado) => {
    const batch = doisEstados()
    batch.addRule({ column: 'vigenciaFim', value: '15/12/2026', ...filtro })
    batch.refresh()
    const dias = coluna(batch, 'vigenciaFim').map((v) => (v === '2026-12-15' ? 'X' : v!.slice(8)))
    expect(dias).toEqual(esperado)
  })

  it('aplica em ordem, e remover uma regra recalcula as seguintes', () => {
    const batch = doisEstados()
    batch.addRule({ column: 'fonte', value: 'A' })
    batch.addRule({
      column: 'fonte',
      value: 'B',
      current: { op: 'igual', value: 'A' },
      ufs: ['RS'],
    })
    const { rules } = batch.refresh()
    expect(coluna(batch, 'fonte')).toEqual(['B', 'B', 'A', 'A'])
    expect(rules.map((r) => r.effect)).toEqual([
      { matched: 4, changed: 4, files: 2 },
      { matched: 2, changed: 2, files: 1 },
    ])

    batch.removeRule(rules[0]!.id)
    expect(batch.refresh().rules[0]!.effect.changed).toBe(0)
    expect(coluna(batch, 'fonte')).toEqual(Array(4).fill('IBPT'))
    batch.undo()
    expect(batch.refresh()).toMatchObject({ rules: [], changedRows: 0 })
  })

  it('revalida: a alteração pode criar ou resolver erros', () => {
    const batch = lote({ 'TabelaIBPTaxRS1.csv': csv({ fim: '1/7/2026' }) })
    expect(batch.refresh().errors).toBe(1)
    batch.addRule({ column: 'vigenciaFim', value: '31/12/2026' })
    expect(batch.refresh().errors).toBe(0)
    batch.addRule({ column: 'vigenciaFim', value: '01/01/2026' })
    batch.refresh()
    expect(problemas(batch)).toEqual({ 'vigencia-invertida': 1 })
  })

  it.each([
    ['vigenciaFim', '31/02/2026'],
    ['vigenciaFim', ''],
    ['estadual', 'abc'],
    ['uf', 'XX'],
    ['tipo', '9'],
  ])('recusa %s = "%s"', (column, value) => {
    expect(() => doisEstados().addRule({ column, value })).toThrow()
  })

  it('altera colunas desconhecidas', () => {
    const batch = lote({ 'a_RS.csv': bytes(`${HEADER};Obs\n${linha()};x\n`), 'b_SP.csv': csv({}) })
    batch.addRule({ column: 'extra:Obs', value: 'y' })
    expect(batch.refresh().rules[0]!.effect).toEqual({ matched: 1, changed: 1, files: 1 })
  })
})

describe('consulta', () => {
  it('pagina atravessando arquivos e filtra só as alteradas', () => {
    const batch = doisEstados()
    batch.addRule({ column: 'fonte', value: 'Z', tipos: ['0'], ufs: ['SP'] })
    batch.refresh()
    expect(batch.rows({}, 1, 2).rows.map((r) => [r.fileId, r.line])).toEqual([
      ['1', 3],
      ['2', 2],
    ])
    expect(batch.rows({}, 1, 2).total).toBe(4)
    expect(batch.rows({ onlyChanged: true }, 1, 5)).toMatchObject({ total: 2, rows: [{ line: 3 }] })
    expect(batch.rows({ fileId: '2' }, 0, 1)).toMatchObject({ total: 2, rows: [{ line: 2 }] })
  })
})

describe('exportação', () => {
  it('gera um INSERT por linha, na ordem do SELECT e com aspas simples', () => {
    const batch = lote({ 'TabelaIBPTaxRS1.csv': csv({}, { codigo: '01012900' }) })
    const texto1 = texto(batch.export('arquivo', 'x.erp').bytes)
    expect(texto1.split('\r\n')[0]).toBe(
      'insert into estClassificacaoFiscalIBPT (e146ClassifFiscal,e146Tipo,e146UF,' +
        'e146AliquotaNacionalFederal,e146AliquotaImportadaFederal,e146AliquotaEstadual,' +
        'e146AliquotaMunicipal,e146DataVigenciaInicial,e146DataVigenciaFinal,e146Chave,' +
        "e146Versao,e146Fonte) values ('01012100','N','RS','13.45','15.45','17.00','0.00'," +
        "'2026-06-01','2026-06-30','ABC123','26.1.A','IBPT');",
    )
    expect(texto1.match(/\r\n/g)).toHaveLength(2)
    expect(texto1.endsWith(');\r\n')).toBe(true)
  })

  it('duplica o apóstrofo, para não quebrar o comando', () => {
    const batch = lote({ 'TabelaIBPTaxRS1.csv': csv({}) })
    batch.addRule({ column: 'fonte', value: "D'Oeste" })
    batch.refresh()
    expect(linhasSql(batch)[0]).toContain("'D''Oeste');")
  })

  it('sem EX na tabela, vale a última linha do código, na posição da primeira', () => {
    const batch = lote({
      'TabelaIBPTaxRS1.csv': csv({}, { codigo: '01012900' }, { ex: '01', nacional: '20.00' }),
    })
    expect(batch.refresh().output).toEqual({ records: 2, merged: 1 })
    const [primeira, segunda] = linhasSql(batch)
    expect(primeira).toContain("('01012100','N','RS','20.00'")
    expect(segunda).toContain("('01012900','N','RS','13.45'")
  })

  it('grava N para NCM e S para NBS e serviços', () => {
    const batch = lote({
      'TabelaIBPTaxRS1.csv': csv(
        {},
        { codigo: '101011100', tipo: '1' },
        { codigo: '0101', tipo: '2' },
      ),
    })
    expect(linhasSql(batch).map((l) => /values \((.*?),'RS'/.exec(l)![1])).toEqual([
      "'01012100','N'",
      "'101011100','S'",
      "'0101','S'",
    ])
  })

  it('usa o nome escolhido, compacta em ZIP e deixa de fora os arquivos com erro', () => {
    const batch = lote({
      'TabelaIBPTaxSP1.csv': csv({}),
      'TabelaIBPTaxRJ1.csv': csv({ codigo: '1' }),
    })
    const nome = defaultFileName('26.1.A')
    expect(nome).toBe('lista.insert.ibpt_26_1_A.erp')
    const direto = batch.export('arquivo', nome)
    const zip = batch.export('zip', nome)
    expect([direto.fileName, zip.fileName]).toEqual([nome, 'lista.insert.ibpt_26_1_A.zip'])
    expect(unzipSync(zip.bytes)[nome]).toEqual(direto.bytes)
    expect(direto.skipped).toEqual([
      { name: 'TabelaIBPTaxRJ1.csv', reason: 'Tem erros de validação.' },
    ])
    expect(() => batch.export('arquivo', 'a/b.erp')).toThrow('nome de arquivo')
  })

  it('recusa mais de uma versão no mesmo arquivo', () => {
    const batch = lote({
      'TabelaIBPTaxSP1.csv': csv({}),
      'TabelaIBPTaxRS1.csv': csv({ versao: '26.1.B' }),
    })
    expect(() => batch.export('arquivo', 'x.erp')).toThrow('única versão')
  })

  it('o relatório lista origem, regras e linhas afetadas', () => {
    const batch = doisEstados()
    batch.addRule({ column: 'vigenciaFim', value: '31/12/2026', ufs: ['RS'] })
    batch.refresh()
    const relatorio = texto(batch.report('15/06/2026 10:00').bytes)
    expect(relatorio).toContain('Gerado em: 15/06/2026 10:00')
    expect(relatorio).toContain('- TabelaIBPTaxRS1.csv | UF RS | 2 linhas')
    expect(relatorio).toContain(
      '1. Vigência final = 31/12/2026 (UF RS) | 2 linhas alteradas em 1 arquivos',
    )
  })

  it('CSV e Excel com os mesmos dados geram a mesma saída', () => {
    const celulas = [1012100, '', 0, 'Cavalos', 13.45, 15.45, 17, 0, 46174, 46203]
    const excel = xlsx({ D: [HEADER.split(';'), [...celulas, 'ABC123', '26.1.A', 'IBPT']] })
    const saida = (nome: string, dados: Uint8Array) =>
      texto(lote({ [nome]: dados }).export('arquivo', 'x.erp').bytes)
    expect(saida('TabelaIBPTaxRS1.xlsx', excel)).toBe(saida('TabelaIBPTaxRS1.csv', csv({})))
  })
})
