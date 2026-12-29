/** Campos do modelo canônico, na ordem do layout público do IBPT (com a UF à frente). */
export const FIELDS = [
  'uf',
  'codigo',
  'ex',
  'tipo',
  'descricao',
  'nacionalFederal',
  'importadosFederal',
  'estadual',
  'municipal',
  'vigenciaInicio',
  'vigenciaFim',
  'chave',
  'versao',
  'fonte',
] as const

export type Field = (typeof FIELDS)[number]
export type FieldType = 'texto' | 'codigo' | 'decimal' | 'data'

export interface FieldDef {
  label: string
  type: FieldType
  /** Obrigatório: a coluna precisa existir (ou ser mapeada) e nenhum valor pode ficar vazio. */
  required: boolean
}

export const FIELD_DEFS: Record<Field, FieldDef> = {
  uf: { label: 'UF', type: 'texto', required: true },
  codigo: { label: 'Código', type: 'codigo', required: true },
  ex: { label: 'EX', type: 'codigo', required: false },
  tipo: { label: 'Tipo', type: 'codigo', required: true },
  descricao: { label: 'Descrição', type: 'texto', required: false },
  nacionalFederal: { label: 'Nacional federal', type: 'decimal', required: true },
  importadosFederal: { label: 'Importados federal', type: 'decimal', required: true },
  estadual: { label: 'Estadual', type: 'decimal', required: true },
  municipal: { label: 'Municipal', type: 'decimal', required: true },
  vigenciaInicio: { label: 'Vigência inicial', type: 'data', required: true },
  vigenciaFim: { label: 'Vigência final', type: 'data', required: true },
  chave: { label: 'Chave', type: 'texto', required: false },
  versao: { label: 'Versão', type: 'texto', required: false },
  fonte: { label: 'Fonte', type: 'texto', required: false },
}

export const UFS = [
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA',
  'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
] as const // prettier-ignore

export const TIPO = { NCM: '0', NBS: '1', LC116: '2' } as const

/** Colunas fora do layout conhecido usam este prefixo, seguido do nome original. */
export const EXTRA_PREFIX = 'extra:'

/** Id de coluna: um `Field` ou `extra:<nome original>`. */
export type ColumnId = string

export function isField(column: ColumnId): column is Field {
  return column in FIELD_DEFS
}

export function columnLabel(column: ColumnId): string {
  return isField(column) ? FIELD_DEFS[column].label : column.slice(EXTRA_PREFIX.length)
}

/** Valores por coluna. Vazio é sempre `''`. */
export type Columns = Record<ColumnId, string[]>

export type Severity = 'erro' | 'aviso'

/** Um problema. Ocorrências iguais em várias linhas do mesmo arquivo são agrupadas. */
export interface Issue {
  /** `null` quando o problema é do lote, não de um arquivo. */
  fileId: string | null
  fileName: string
  severity: Severity
  code: string
  column: ColumnId | null
  value: string
  message: string
  /** Quantidade de linhas afetadas. */
  count: number
  /** Intervalos de linhas da planilha original, inclusivos. */
  lines: [number, number][]
}
