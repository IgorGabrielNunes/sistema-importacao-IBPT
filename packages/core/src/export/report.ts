import type { RuleEffect } from '../edit'

export interface ReportData {
  /** Data e hora já no fuso do usuário. */
  createdAt: string
  exported: { name: string; ufs: string[]; rows: number }[]
  skipped: { name: string; reason: string }[]
  output: { records: number; merged: number; unmapped: number }
  rules: { description: string; effect: RuleEffect }[]
}

export function buildReport({ createdAt, exported, skipped, output, rules }: ReportData): string {
  const n = (value: number) => value.toLocaleString('pt-BR')
  const total = exported.reduce((sum, file) => sum + file.rows, 0)
  return [
    'ALIARE | SOLUTION ERP',
    'RELATÓRIO DE ALTERAÇÕES - TABELA IBPT',
    `Gerado em: ${createdAt}`,
    '',
    `ARQUIVOS EXPORTADOS (${exported.length} arquivos, ${n(total)} linhas)`,
    ...exported.map((f) => `- ${f.name} | UF ${f.ufs.join(', ')} | ${n(f.rows)} linhas`),
    '',
    'REGISTROS NO ARQUIVO DO ERP',
    `- ${n(output.records)} comandos insert`,
    `- ${n(output.merged)} linhas com EX regravaram o mesmo código (a tabela do ERP não tem EX)`,
    `- ${n(output.unmapped)} linhas fora do arquivo por tipo sem valor definido em e146Tipo`,
    '',
    `ARQUIVOS NÃO EXPORTADOS (${skipped.length})`,
    ...(skipped.length ? skipped.map((f) => `- ${f.name} | ${f.reason}`) : ['- nenhum']),
    '',
    `REGRAS APLICADAS, EM ORDEM (${rules.length})`,
    ...(rules.length
      ? rules.map(
          (rule, i) =>
            `${i + 1}. ${rule.description} | ${n(rule.effect.changed)} linhas alteradas ` +
            `em ${n(rule.effect.files)} arquivos`,
        )
      : ['- nenhuma']),
    '',
  ].join('\r\n')
}
