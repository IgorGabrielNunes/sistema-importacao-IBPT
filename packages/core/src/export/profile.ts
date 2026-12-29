import type { Field } from '../model'

export interface ProfileColumn {
  field: Field
  /** Nome no cabeçalho do CSV. */
  header: string
  /** Sempre entre aspas. As demais só recebem aspas quando o conteúdo exige. */
  quoted: boolean
}

export interface ExportProfile {
  columns: ProfileColumn[]
  includeHeader: boolean
  delimiter: string
  encoding: 'utf-8' | 'windows-1252'
  bom: boolean
  eol: '\n' | '\r\n'
  date: 'YYYY-MM-DD' | 'DD/MM/YYYY'
  decimal: '.' | ','
  /** Texto gravado, sem aspas, no lugar de valores vazios. */
  nullValue: string
}

/**
 * Perfil de saída: é aqui que se muda o formato do CSV.
 *
 * SUPOSIÇÃO: nada abaixo foi confirmado, porque ainda não há um CSV real do pgAdmin em
 * `samples/expected/`. Colunas, ordem, nomes e aspas devem ser conferidos quando ele chegar.
 */
export const defaultProfile: ExportProfile = {
  columns: [
    { field: 'uf', header: 'uf', quoted: true },
    { field: 'codigo', header: 'codigo', quoted: true },
    { field: 'ex', header: 'ex', quoted: true },
    { field: 'tipo', header: 'tipo', quoted: true },
    { field: 'descricao', header: 'descricao', quoted: true },
    { field: 'nacionalFederal', header: 'nacionalfederal', quoted: false },
    { field: 'importadosFederal', header: 'importadosfederal', quoted: false },
    { field: 'estadual', header: 'estadual', quoted: false },
    { field: 'municipal', header: 'municipal', quoted: false },
    { field: 'vigenciaInicio', header: 'vigenciainicio', quoted: false },
    { field: 'vigenciaFim', header: 'vigenciafim', quoted: false },
    { field: 'chave', header: 'chave', quoted: true },
    { field: 'versao', header: 'versao', quoted: true },
    { field: 'fonte', header: 'fonte', quoted: true },
  ],
  includeHeader: true,
  delimiter: ',',
  encoding: 'utf-8',
  bom: false,
  eol: '\n',
  date: 'YYYY-MM-DD',
  decimal: '.',
  nullValue: '',
}
