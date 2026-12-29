import type { Field } from '../model'

/**
 * Perfil de saída: é aqui que se muda o formato do arquivo importado pelo ERP.
 *
 * Reproduz o SELECT em `estClassificacaoFiscalIBPT` já com os replaces que eram feitos à mão:
 * um INSERT por linha, valores entre aspas simples e sem cabeçalho.
 */
export const erpProfile = {
  table: 'estClassificacaoFiscalIBPT',
  /** Colunas do INSERT, na ordem do SELECT. A tabela não tem EX nem descrição. */
  columns: [
    ['e146ClassifFiscal', 'codigo'],
    ['e146Tipo', 'tipo'],
    ['e146UF', 'uf'],
    ['e146AliquotaNacionalFederal', 'nacionalFederal'],
    ['e146AliquotaImportadaFederal', 'importadosFederal'],
    ['e146AliquotaEstadual', 'estadual'],
    ['e146AliquotaMunicipal', 'municipal'],
    ['e146DataVigenciaInicial', 'vigenciaInicio'],
    ['e146DataVigenciaFinal', 'vigenciaFim'],
    ['e146Chave', 'chave'],
    ['e146Versao', 'versao'],
    ['e146Fonte', 'fonte'],
  ] satisfies [string, Field][],
  /**
   * Tipo do IBPT para o valor do domínio TipoClassifFiscal.
   *
   * PENDENTE: só o de NCM foi visto em um arquivo real. Falta o de NBS, que na carga atual vale
   * também para os serviços (tipo 2). Tipos sem valor aqui ficam fora do arquivo, com aviso.
   */
  tipos: { '0': 'N' } as Record<string, string>,
  eol: '\r\n',
}

/** Nome que o ERP procura na pasta raiz: `lista.insert.ibpt_26_2_D.erp`. */
export function defaultFileName(version: string): string {
  return `lista.insert.ibpt_${version.replaceAll('.', '_')}.erp`
}
