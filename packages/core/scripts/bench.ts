/**
 * Gera um lote sintético no volume de referência e mede cada etapa.
 *   pnpm bench                      27 arquivos de 15 mil linhas
 *   pnpm bench --out <pasta>        também grava os arquivos, para testar na interface
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Batch, UFS } from '../src'

const ROWS = 15_000
const outIndex = process.argv.indexOf('--out')
const outDir = outIndex > 0 ? process.argv[outIndex + 1] : undefined

function syntheticCsv(): Uint8Array {
  const lines = [
    'codigo;ex;tipo;descricao;nacionalfederal;importadosfederal;estadual;municipal;' +
      'vigenciainicio;vigenciafim;chave;versao;fonte',
  ]
  for (let i = 0; i < ROWS; i++) {
    const code = String(1_010_000 + i * 6_000).padStart(8, '0')
    const rate = (10 + (i % 900) / 100).toFixed(2)
    const text = `"Produto sintetico numero ${i}, com uma descricao de tamanho parecido com o real"`
    lines.push(
      `${code};;0;${text};${rate};15.45;17.00;0.00;01/01/2026;30/06/2026;ABC123;26.1.A;IBPT/teste`,
    )
  }
  return new TextEncoder().encode(lines.join('\r\n') + '\r\n')
}

function measure<T>(label: string, run: () => T): T {
  const start = performance.now()
  const result = run()
  console.log(`${label.padEnd(46)} ${(performance.now() - start).toFixed(0).padStart(7)} ms`)
  return result
}

const content = syntheticCsv()
const files = UFS.map((uf) => [`TabelaIBPTax${uf}26.1.A.csv`, content] as const)
if (outDir) {
  mkdirSync(outDir, { recursive: true })
  for (const [name, bytes] of files) writeFileSync(join(outDir, name), bytes)
}

const total = (ROWS * files.length).toLocaleString('pt-BR')
console.log(`${files.length} arquivos, ${total} linhas, Node ${process.version}\n`)

const batch = new Batch('2026-03-01')
const start = performance.now()
measure('Leitura e normalização', () =>
  files.forEach(([name, bytes]) => batch.addFile(name, bytes)),
)
measure('Validação do lote', () => batch.refresh())
measure('Alteração em massa: prévia', () =>
  batch.previewRule({ column: 'vigenciaFim', value: '31/12/2026' }),
)
measure('Alteração em massa: aplicar e revalidar', () => {
  batch.addRule({ column: 'vigenciaFim', value: '31/12/2026' })
  batch.refresh()
})
measure('Exportação em ZIP', () => batch.export('zip', 'lista.erp'))
measure('Exportação do .erp', () => batch.export('arquivo', 'lista.erp'))
console.log(`\nTotal ${((performance.now() - start) / 1000).toFixed(1)} s`)
console.log(`Memória (RSS) ${(process.memoryUsage().rss / 2 ** 20).toFixed(0)} MB`)
