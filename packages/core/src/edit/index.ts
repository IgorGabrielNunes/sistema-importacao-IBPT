import {
  FIELD_DEFS,
  TIPO,
  columnLabel,
  isField,
  type ColumnId,
  type Columns,
  type Field,
} from '../model'
import { restoreCode, restoreEx } from '../normalize/code'
import { parseDate } from '../normalize/date'
import { parseDecimal } from '../normalize/decimal'
import { isUf } from '../normalize/uf'

export type CurrentValueFilter =
  | { op: 'igual'; value: string }
  | { op: 'vazio' }
  | { op: 'anterior'; value: string }
  | { op: 'posterior'; value: string }

export interface RuleInput {
  column: ColumnId
  value: string
  /** Vazio ou ausente significa todas. */
  ufs?: string[]
  tipos?: string[]
  /** Condição sobre o valor atual da própria coluna alterada. */
  current?: CurrentValueFilter
}

export interface Rule extends RuleInput {
  id: string
}

export interface RuleEffect {
  /** Linhas que atendem aos filtros. */
  matched: number
  /** Linhas cujo valor mudou de fato. */
  changed: number
  files: number
}

/** Converte o valor digitado para a forma canônica da coluna ou lança um erro para o usuário. */
export function parseInput(column: ColumnId, raw: string): string {
  if (!isField(column) || column === 'descricao') return raw
  const text = raw.trim()
  if (text === '') return ''
  const fail = (hint: string): never => {
    throw new Error(`Valor inválido para "${columnLabel(column)}": ${hint}`)
  }
  switch (FIELD_DEFS[column].type) {
    case 'data':
      return parseDate(text) ?? fail('informe uma data existente, em DD/MM/AAAA.')
    case 'decimal':
      return parseDecimal(text)?.value ?? fail('informe um decimal, como 13,45.')
    case 'codigo':
      if (!/^\d+$/.test(text)) fail('use só dígitos.')
      if (column === 'tipo' && !(Object.values(TIPO) as string[]).includes(text)) {
        fail('use 0, 1 ou 2.')
      }
      return column === 'ex' ? restoreEx(text) : text
    default:
      if (column !== 'uf') return text
      return isUf(text.toUpperCase()) ? text.toUpperCase() : fail('UF inexistente.')
  }
}

/** Valida a regra e devolve uma cópia com os valores na forma canônica. */
export function prepareRule(input: RuleInput): RuleInput {
  const { column, current } = input
  const rule: RuleInput = { column, value: parseInput(column, input.value) }
  if (isField(column) && FIELD_DEFS[column].required && rule.value === '') {
    throw new Error(`"${columnLabel(column)}" é obrigatório e não pode ficar vazio.`)
  }
  if (input.ufs?.length) rule.ufs = [...input.ufs]
  if (input.tipos?.length) rule.tipos = [...input.tipos]
  if (current?.op === 'vazio') rule.current = { op: 'vazio' }
  else if (current) {
    const isDate = isField(column) && FIELD_DEFS[column].type === 'data'
    if (current.op !== 'igual' && !isDate) {
      throw new Error('"Anterior a" e "posterior a" só valem para colunas de data.')
    }
    if (current.value.trim() === '') throw new Error('Informe o valor atual a comparar.')
    rule.current = { op: current.op, value: parseInput(column, current.value) }
  }
  return rule
}

function currentMatcher(filter: CurrentValueFilter | undefined): (value: string) => boolean {
  switch (filter?.op) {
    case undefined:
      return () => true
    case 'vazio':
      return (value) => value === ''
    case 'igual':
      return (value) => value === filter.value
    // Datas em AAAA-MM-DD comparam corretamente como texto. Vazio não é anterior a nada.
    case 'anterior':
      return (value) => value !== '' && value < filter.value
    case 'posterior':
      return (value) => value > filter.value
  }
}

/** Chama `visit` para cada linha atendida e devolve quantas foram. */
export function eachMatch(
  columns: Columns,
  rule: RuleInput,
  visit: (row: number, before: string, after: string) => void,
): number {
  const target = columns[rule.column]
  if (!target) return 0
  const { uf, tipo } = columns as Record<Field, string[]>
  const ufs = rule.ufs && new Set(rule.ufs)
  const tipos = rule.tipos && new Set(rule.tipos)
  const matches = currentMatcher(rule.current)
  let matched = 0
  for (let i = 0; i < target.length; i++) {
    const before = target[i]!
    if (ufs && !ufs.has(uf[i]!)) continue
    if (tipos && !tipos.has(tipo[i]!)) continue
    if (!matches(before)) continue
    matched++
    visit(i, before, newValue(rule, tipo[i]!))
  }
  return matched
}

function newValue(rule: RuleInput, tipo: string): string {
  return rule.column === 'codigo' ? restoreCode(rule.value, tipo) : rule.value
}

/**
 * Aplica as regras em ordem sobre os dados originais, sem modificá-los: só as colunas alteradas
 * são copiadas. Cada regra enxerga o resultado das anteriores.
 */
export function applyRules(
  originals: Columns[],
  rules: RuleInput[],
): { current: Columns[]; effects: RuleEffect[] } {
  const current = originals.map((columns) => ({ ...columns }))
  const effects = rules.map((rule) => {
    const effect: RuleEffect = { matched: 0, changed: 0, files: 0 }
    current.forEach((columns, fileIndex) => {
      let copy: string[] | null = null
      let changed = 0
      effect.matched += eachMatch(columns, rule, (row, before, after) => {
        if (before === after) return
        copy ??= columns[rule.column]!.slice()
        copy[row] = after
        changed++
      })
      if (copy) current[fileIndex]![rule.column] = copy
      if (changed > 0) effect.files++
      effect.changed += changed
    })
    return effect
  })
  return { current, effects }
}

const OP_LABEL = { igual: 'igual a', anterior: 'anterior a', posterior: 'posterior a' } as const

function display(column: ColumnId, value: string): string {
  if (value === '') return '(vazio)'
  const isDate = isField(column) && FIELD_DEFS[column].type === 'data'
  return isDate ? value.split('-').reverse().join('/') : value
}

/** Descrição em português, usada na tela e no relatório. */
export function describeRule(rule: RuleInput): string {
  const label = columnLabel(rule.column)
  const filters = [rule.ufs ? `UF ${rule.ufs.join(', ')}` : 'todas as UFs']
  if (rule.tipos) filters.push(`tipo ${rule.tipos.join(', ')}`)
  if (rule.current?.op === 'vazio') filters.push('valor atual vazio')
  else if (rule.current) {
    const value = display(rule.column, rule.current.value)
    filters.push(`valor atual ${OP_LABEL[rule.current.op]} ${value}`)
  }
  return `${label} = ${display(rule.column, rule.value)} (${filters.join('; ')})`
}
