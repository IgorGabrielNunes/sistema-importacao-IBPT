import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

const HEADER =
  'codigo;ex;tipo;descricao;nacionalfederal;importadosfederal;estadual;municipal;' +
  'vigenciainicio;vigenciafim;chave;versao;fonte'

function tabela(uf: string) {
  const fim = '13.45;15.45;17.00;0.00;01/01/2026;30/06/2026;ABC123;26.1.A;IBPT'
  const linhas = [`01012100;;0;"Cavalos";${fim}`, `0101;;2;"Servicos";${fim}`]
  return {
    name: `TabelaIBPTax${uf}26.1.A.csv`,
    mimeType: 'text/csv',
    buffer: Buffer.from([HEADER, ...linhas, ''].join('\r\n')),
  }
}

test('importa os estados, troca a vigência final de todos e baixa o arquivo do ERP', async ({
  page,
}) => {
  const erros: string[] = []
  page.on('pageerror', (error) => erros.push(error.message))
  await page.goto('/')
  await page
    .getByTestId('arquivos')
    .setInputFiles([
      tabela('RS'),
      tabela('SP'),
      { name: 'manual.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') },
    ])
  await expect(page.getByTestId('arquivo')).toHaveCount(2)
  await expect(page.getByText('1 arquivo ignorado')).toBeVisible()

  const valor = page.getByTestId('novo-valor')
  await valor.pressSequentially('31022027')
  await expect(page.getByRole('alert')).toContainText('data existente')

  await valor.fill('')
  await valor.pressSequentially('31122027')
  await expect(valor).toHaveValue('31/12/2027')
  await expect(page.getByTestId('previa')).toContainText('4 linhas em 2 arquivos')
  await page.getByRole('button', { name: 'Aplicar em 4 linhas' }).click()
  await expect(page.getByTestId('regra')).toContainText('4 linhas alteradas em 2 arquivos')

  await page.getByRole('tab', { name: 'Dados' }).click()
  const dados = page.getByRole('table', { name: 'Dados' })
  await expect(dados.getByTitle('Antes: 30/06/2026')).toHaveCount(4)

  await expect(page.getByTestId('sem-tipo')).toContainText('2 linhas')
  await expect(page.getByTestId('chamada')).toHaveText(
    "erpArquivoSqlIBPTImportar_novo.Call(!'26.1.A', !'ABC123', ymdtod(2026, 1, 1), ymdtod(2027, 12, 31))",
  )
  const baixar = async (botao: string) => {
    const [arquivo] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: botao }).click(),
    ])
    return arquivo
  }
  await expect(page.getByLabel('Nome do arquivo')).toHaveValue('lista.insert.ibpt_26_1_A')
  const arquivo = await baixar('Baixar arquivo do ERP')
  expect(arquivo.suggestedFilename()).toBe('lista.insert.ibpt_26_1_A.erp')
  const linhas = readFileSync(await arquivo.path(), 'utf8')
    .trim()
    .split('\r\n')
  expect(linhas).toHaveLength(2)
  expect(linhas.every((l) => /^insert into .* values \('01012100','N',.*\);$/.test(l))).toBe(true)
  expect(linhas.every((l) => l.includes("'2026-01-01','2027-12-31'"))).toBe(true)

  await page.getByLabel('Extensão').fill('sql')
  await expect(page.getByText('O ERP só importa sozinho')).toBeVisible()
  expect((await baixar('Baixar arquivo do ERP')).suggestedFilename()).toBe(
    'lista.insert.ibpt_26_1_A.sql',
  )
  await page.getByRole('button', { name: 'Usar nome padrão' }).click()
  await page.getByLabel('Compactar em ZIP').check()
  expect((await baixar('Baixar ZIP')).suggestedFilename()).toBe('lista.insert.ibpt_26_1_A.zip')

  await page.getByRole('button', { name: 'Desfazer última' }).click()
  await expect(page.getByTestId('regra')).toHaveCount(0)
  await expect(dados.getByTitle('Antes: 30/06/2026')).toHaveCount(0)
  expect(erros).toEqual([])
})
