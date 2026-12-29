import { FIELDS, FIELD_DEFS, type Field } from '../model'
import { cellText, isBlankRow, type Cell } from './table'

/** Índice da coluna de origem de cada campo. Campo ausente não aparece. */
export type Mapping = Partial<Record<Field, number>>

const MAX_HEADER_ROW = 30

/** Nomes aceitos, já normalizados por `normalizeName`. */
const SYNONYMS: Record<Field, string[]> = {
  uf: ['uf', 'estado', 'siglauf'],
  codigo: ['codigo', 'cod', 'ncm', 'codigoncm', 'ncmnbs', 'codigoncmnbs', 'classificacaofiscal'],
  ex: ['ex', 'extipi', 'extarifario', 'excecao', 'excecaofiscal'],
  tipo: ['tipo', 'tabela'],
  descricao: ['descricao', 'desc'],
  nacionalFederal: ['nacionalfederal', 'federalnacional', 'aliquotanacionalfederal', 'aliqnac'],
  importadosFederal: [
    'importadosfederal',
    'importadofederal',
    'federalimportados',
    'federalimportado',
    'aliquotaimportadafederal',
    'aliquotaimportadosfederal',
    'aliqimp',
  ],
  estadual: ['estadual', 'aliquotaestadual'],
  municipal: ['municipal', 'aliquotamunicipal'],
  vigenciaInicio: [
    'vigenciainicio',
    'vigenciainicial',
    'iniciovigencia',
    'iniciodavigencia',
    'datavigenciainicial',
    'datavigenciainicio',
  ],
  vigenciaFim: [
    'vigenciafim',
    'vigenciafinal',
    'fimvigencia',
    'fimdavigencia',
    'datavigenciafinal',
    'datavigenciafim',
  ],
  chave: ['chave', 'chaveibpt'],
  versao: ['versao', 'versaoibpt'],
  fonte: ['fonte', 'fonteibpt'],
}

const FIELD_BY_NAME = new Map<string, Field>(
  FIELDS.flatMap((field) => SYNONYMS[field].map((name) => [name, field] as const)),
)

/** Ignora maiúsculas, acentos, espaços e pontuação. */
export function normalizeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

/** Se dois cabeçalhos levam ao mesmo campo, vale o primeiro; o outro segue como coluna extra. */
export function mapHeader(header: Cell[]): Mapping {
  const mapping: Mapping = {}
  header.forEach((cell, index) => {
    const field = FIELD_BY_NAME.get(normalizeName(cellText(cell)))
    if (field && mapping[field] === undefined) mapping[field] = index
  })
  return mapping
}

export interface HeaderMatch {
  /** Posição em `rows`, não o número da linha na planilha. */
  index: number
  mapping: Mapping
  score: number
}

/** Procura o cabeçalho nas primeiras linhas; sem nenhum nome conhecido, usa a linha mais preenchida. */
export function findHeader(rows: Cell[][]): HeaderMatch | null {
  let best: HeaderMatch | null = null
  let widest = { index: -1, filled: 0 }
  for (let index = 0; index < Math.min(rows.length, MAX_HEADER_ROW); index++) {
    const row = rows[index]!
    if (isBlankRow(row)) continue
    const mapping = mapHeader(row)
    const score = Object.keys(mapping).length
    if (score > (best?.score ?? 0)) best = { index, mapping, score }
    const filled = row.filter((cell) => cellText(cell).trim() !== '').length
    if (filled > widest.filled) widest = { index, filled }
  }
  // Uma única coincidência costuma ser um título como "Tabela", não o cabeçalho.
  if (best && best.score >= 2) return best
  return widest.index < 0
    ? null
    : { index: widest.index, mapping: mapHeader(rows[widest.index]!), score: 0 }
}

/** A UF pode vir do nome do arquivo, então não conta como coluna ausente. */
export function missingRequired(mapping: Mapping): Field[] {
  return FIELDS.filter((f) => f !== 'uf' && FIELD_DEFS[f].required && mapping[f] === undefined)
}

/** Identifica arquivos com o mesmo cabeçalho, para reaproveitar o mapeamento manual. */
export function headerSignature(header: Cell[]): string {
  return header.map((cell) => normalizeName(cellText(cell))).join('|')
}
