import { strToU8, zipSync } from 'fflate'
import {
  applyRules,
  describeRule,
  eachMatch,
  prepareRule,
  type Rule,
  type RuleEffect,
  type RuleInput,
} from './edit'
import { insertStatements, type RowRef } from './export/insert'
import { erpProfile } from './export/profile'
import { buildReport } from './export/report'
import { IssueCollector } from './issues'
import {
  EXTRA_PREFIX,
  FIELDS,
  type ColumnId,
  type Columns,
  type Field,
  type Issue,
  type Severity,
} from './model'
import { normalizeTable } from './normalize'
import { isUf, ufFromFileName } from './normalize/uf'
import { parseCsv } from './parse/csv'
import { isCartaz, parseExcel, readSheetNames } from './parse/excel'
import { findHeader, headerSignature, missingRequired, type Mapping } from './parse/header'
import { cellText, type RawTable } from './parse/table'
import { validate, validateBatch } from './validate'

export type FileStatus =
  | 'pronto'
  /** Falta reconhecer colunas obrigatórias: depende do usuário. */
  | 'mapear'
  /** Não é uma tabela (Cartaz, PDF etc.). */
  | 'ignorado'
  | 'falha'

interface PendingMapping {
  table: RawTable
  headerIndex: number
  mapping: Mapping
}

interface BatchFile {
  id: string
  name: string
  status: FileStatus
  reason: string
  /** UF do nome do arquivo ou informada na tela. Só vale quando não há coluna de UF. */
  uf: string
  hasUfColumn: boolean
  sheet: string | null
  otherSheets: string[]
  original: Columns
  /** `original` com as regras aplicadas. */
  columns: Columns
  lines: number[]
  importIssues: Issue[]
  issues: Issue[]
  errors: number
  warnings: number
  pending: PendingMapping | null
}

/** Identificação de uma lista do IBPT: são os parâmetros da rotina de importação do ERP. */
export interface ListInfo {
  versao: string
  chave: string
  start: string
  end: string
  rows: number
}

/** O que sai no arquivo do ERP, considerando só os arquivos sem erro. */
export interface OutputSummary {
  records: number
  /** Linhas com EX que regravaram o mesmo código, já que a tabela do ERP não tem EX. */
  merged: number
  /** Linhas fora do arquivo porque o valor de `e146Tipo` ainda não é conhecido. */
  unmapped: number
}

export interface FileSummary {
  id: string
  name: string
  status: FileStatus
  reason: string
  uf: string
  hasUfColumn: boolean
  /** UFs encontradas nas linhas. */
  ufs: string[]
  rows: number
  versions: string[]
  /** Combinações de versão, chave e vigência, da mais frequente para a menos. */
  lists: ListInfo[]
  /** Quantidade de linhas com erro e com aviso, somadas por problema. */
  errors: number
  warnings: number
  sheet: string | null
  otherSheets: string[]
  extraColumns: string[]
  /** Presente só com status `mapear`. */
  mapping: { header: string[]; current: Mapping; missing: Field[] } | null
}

export interface RuleSummary extends Rule {
  description: string
  effect: RuleEffect
}

export interface BatchSummary {
  files: FileSummary[]
  rules: RuleSummary[]
  output: OutputSummary
  rows: number
  changedRows: number
  errors: number
  warnings: number
  /** UFs presentes nos arquivos prontos. */
  ufs: string[]
  /** Colunas que existem no lote, canônicas e extras. */
  columns: ColumnId[]
}

export interface RowFilter {
  fileId?: string
  onlyChanged?: boolean
}

export interface RowView {
  fileId: string
  fileName: string
  line: number
  values: Record<ColumnId, string>
  /** Colunas alteradas por regras, com o valor original. */
  changed: Record<ColumnId, string>
}

export interface IssueFilter {
  severity?: Severity
  fileId?: string
  code?: string
  /** Busca em arquivo, coluna, valor e mensagem. */
  text?: string
}

export interface RulePreview {
  description: string
  matched: number
  changed: number
  files: number
  sample: {
    fileName: string
    line: number
    uf: string
    codigo: string
    before: string
    after: string
  }[]
}

export interface ExportResult {
  fileName: string
  bytes: Uint8Array<ArrayBuffer>
  exported: number
  skipped: { name: string; reason: string }[]
}

/** `zip` compacta o mesmo arquivo, que passa de 100 MB no lote completo. */
export type ExportMode = 'arquivo' | 'zip'

const SAMPLE_SIZE = 8
const byName = (a: string, b: string) => a.localeCompare(b, 'pt-BR')
const unique = (values: string[]) => [...new Set(values)].filter(Boolean).sort(byName)

/** Lote em memória. Guarda os dados completos; quem usa recebe só resumos e páginas. */
export class Batch {
  private files: BatchFile[] = []
  private rules: Rule[] = []
  private effects: RuleEffect[] = []
  private batchIssues: Issue[] = []
  /** Mapeamentos manuais, por assinatura de cabeçalho. */
  private readonly mappings = new Map<string, Mapping>()
  private changedIndex = new Map<string, number[]>()
  private output: OutputSummary & { rows: RowRef[] } = {
    records: 0,
    merged: 0,
    unmapped: 0,
    rows: [],
  }
  private nextId = 1

  /** `today` é a data civil do usuário, em `YYYY-MM-DD`. */
  constructor(private readonly today: string) {}

  /** Lê e normaliza um arquivo. Nunca lança: a falha fica registrada só nele. */
  addFile(name: string, bytes: Uint8Array): void {
    const file: BatchFile = {
      id: String(this.nextId++),
      name,
      status: 'falha',
      reason: '',
      uf: ufFromFileName(name),
      hasUfColumn: false,
      sheet: null,
      otherSheets: [],
      original: {},
      columns: {},
      lines: [],
      importIssues: [],
      issues: [],
      errors: 0,
      warnings: 0,
      pending: null,
    }
    this.files.push(file)
    try {
      this.load(file, bytes)
    } catch (error) {
      file.status = 'falha'
      file.reason = error instanceof Error ? error.message : String(error)
    }
  }

  private load(file: BatchFile, bytes: Uint8Array): void {
    const extension = /\.([^.]+)$/.exec(file.name)?.[1]?.toLowerCase() ?? ''
    let table: RawTable
    if (extension === 'csv') {
      table = parseCsv(bytes)
    } else if (extension === 'xlsx' || extension === 'xls') {
      if (isCartaz(readSheetNames(bytes))) {
        file.status = 'ignorado'
        file.reason =
          'Cartaz do IBPT, feito para impressão: não tem vigência. Use o CSV TabelaIBPTax da mesma UF.'
        return
      }
      table = parseExcel(bytes)
    } else {
      file.status = 'ignorado'
      file.reason = 'Formato não suportado. São aceitos .csv, .xlsx e .xls.'
      return
    }
    file.sheet = table.sheet
    file.otherSheets = table.otherSheets
    const header = findHeader(table.rows)
    if (!header) throw new Error('O arquivo está vazio.')
    const headerRow = table.rows[header.index]!
    const mapping = this.mappings.get(headerSignature(headerRow)) ?? header.mapping
    this.normalize(file, { table, headerIndex: header.index, mapping })
  }

  private normalize(file: BatchFile, source: PendingMapping): void {
    const { table, headerIndex, mapping } = source
    if (missingRequired(mapping).length > 0) {
      file.status = 'mapear'
      file.reason = 'Há colunas obrigatórias que não foram reconhecidas.'
      file.pending = source
      return
    }
    const issues = new IssueCollector(file.id, file.name)
    const { columns, lines } = normalizeTable(table, headerIndex, mapping, file.uf, issues)
    file.pending = null
    if (lines.length === 0) {
      file.status = 'falha'
      file.reason = 'O arquivo tem cabeçalho, mas nenhuma linha de dados.'
      return
    }
    file.status = 'pronto'
    file.reason = ''
    file.original = columns
    file.lines = lines
    file.hasUfColumn = mapping.uf !== undefined
    file.importIssues = issues.list()
  }

  removeFile(id: string): void {
    this.files = this.files.filter((file) => file.id !== id)
  }

  /** Corrige a UF de um arquivo sem coluna de UF. */
  setUf(id: string, uf: string): void {
    if (!isUf(uf)) throw new Error(`UF inexistente: ${uf}.`)
    const file = this.file(id)
    if (file.hasUfColumn) throw new Error('A UF deste arquivo vem da coluna da planilha.')
    file.uf = uf
    if (file.status === 'pronto') {
      file.original.uf = new Array<string>(file.lines.length).fill(uf)
    }
  }

  /** Aplica o mapeamento a todos os arquivos pendentes com o mesmo cabeçalho. */
  setMapping(id: string, mapping: Mapping): void {
    const { pending } = this.file(id)
    if (!pending) throw new Error('Este arquivo não precisa de mapeamento.')
    if (missingRequired(mapping).length > 0) {
      throw new Error('Associe todas as colunas obrigatórias.')
    }
    const indexes = Object.values(mapping)
    if (new Set(indexes).size !== indexes.length) {
      throw new Error('A mesma coluna foi associada a mais de um campo.')
    }
    const signatureOf = (p: PendingMapping) => headerSignature(p.table.rows[p.headerIndex]!)
    const signature = signatureOf(pending)
    this.mappings.set(signature, mapping)
    for (const file of this.files) {
      if (file.pending && signatureOf(file.pending) === signature) {
        this.normalize(file, { ...file.pending, mapping })
      }
    }
  }

  previewRule(input: RuleInput): RulePreview {
    const rule = prepareRule(input)
    const preview: RulePreview = {
      description: describeRule(rule),
      matched: 0,
      changed: 0,
      files: 0,
      sample: [],
    }
    for (const file of this.ready()) {
      let changed = 0
      preview.matched += eachMatch(file.columns, rule, (row, before, after) => {
        if (before === after) return
        // Uma linha por arquivo na amostra, para mostrar o alcance da regra.
        if (changed === 0 && preview.sample.length < SAMPLE_SIZE) {
          preview.sample.push({
            fileName: file.name,
            line: file.lines[row]!,
            uf: file.columns.uf![row]!,
            codigo: file.columns.codigo![row]!,
            before,
            after,
          })
        }
        changed++
      })
      preview.changed += changed
      if (changed > 0) preview.files++
    }
    return preview
  }

  addRule(input: RuleInput): void {
    this.rules.push({ ...prepareRule(input), id: String(this.nextId++) })
  }

  removeRule(id: string): void {
    this.rules = this.rules.filter((rule) => rule.id !== id)
  }

  undo(): void {
    this.rules.pop()
  }

  /** Reaplica as regras e revalida. Deve ser chamado após qualquer mudança no lote. */
  refresh(): BatchSummary {
    const ready = this.ready()
    const { current, effects } = applyRules(
      ready.map((file) => file.original),
      this.rules,
    )
    this.effects = effects
    ready.forEach((file, i) => (file.columns = current[i]!))
    this.changedIndex.clear()

    const validated = validate(ready, this.today)
    this.batchIssues = validateBatch(ready)
    for (const file of ready) {
      file.issues = [...file.importIssues, ...validated.get(file.id)!]
      file.errors = countLines(file.issues, 'erro')
      file.warnings = countLines(file.issues, 'aviso')
    }
    this.output = this.buildOutput()
    return this.summary()
  }

  private summary(): BatchSummary {
    const ready = this.ready()
    const { records, merged, unmapped } = this.output
    const present = new Set(ready.flatMap((file) => Object.keys(file.columns)))
    const extras = [...present].filter((column) => column.startsWith(EXTRA_PREFIX)).sort(byName)
    return {
      files: this.files.map(summarizeFile),
      rules: this.rules.map((rule, i) => ({
        ...rule,
        description: describeRule(rule),
        effect: this.effects[i]!,
      })),
      output: { records, merged, unmapped },
      rows: ready.reduce((sum, file) => sum + file.lines.length, 0),
      changedRows: ready.reduce((sum, file) => sum + this.changedRows(file).length, 0),
      errors: ready.reduce((sum, file) => sum + file.errors, 0),
      warnings: ready.reduce((sum, file) => sum + file.warnings, 0) + this.batchIssues.length,
      ufs: unique(ready.flatMap((file) => unique(file.columns.uf!))),
      columns: [...FIELDS, ...extras],
    }
  }

  rows(filter: RowFilter, offset: number, limit: number): { total: number; rows: RowView[] } {
    const rows: RowView[] = []
    let total = 0
    for (const file of this.ready()) {
      if (filter.fileId && file.id !== filter.fileId) continue
      const index = filter.onlyChanged ? this.changedRows(file) : null
      const length = index ? index.length : file.lines.length
      const from = Math.max(0, offset - total)
      for (let i = from; i < length && rows.length < limit; i++) {
        rows.push(rowView(file, index ? index[i]! : i))
      }
      total += length
    }
    return { total, rows }
  }

  issues(filter: IssueFilter, offset: number, limit: number) {
    const text = filter.text?.trim().toLowerCase()
    const all = [...this.batchIssues, ...this.ready().flatMap((file) => file.issues)]
    const found = all.filter(
      (issue) =>
        (!filter.severity || issue.severity === filter.severity) &&
        (!filter.fileId || issue.fileId === filter.fileId) &&
        (!filter.code || issue.code === filter.code) &&
        (!text ||
          [issue.fileName, issue.column ?? '', issue.value, issue.message]
            .join('\n')
            .toLowerCase()
            .includes(text)),
    )
    // Erros primeiro, sem perder a ordem por arquivo.
    const sorted = [
      ...found.filter((issue) => issue.severity === 'erro'),
      ...found.filter((issue) => issue.severity === 'aviso'),
    ]
    return { total: sorted.length, issues: sorted.slice(offset, offset + limit) }
  }

  /**
   * Linhas do arquivo do ERP. A tabela não tem EX, então cada código guarda só a última linha,
   * na posição da primeira. É o que a carga atual faz com `for each ... when none new`.
   */
  private buildOutput(): OutputSummary & { rows: RowRef[] } {
    const files = this.exportable()
    // Sem EX, a validação já garante código único. Só estes precisam da busca por chave.
    const codesWithEx = new Set<string>()
    for (const { columns } of files) {
      columns.ex!.forEach((ex, row) => ex && codesWithEx.add(columns.codigo![row]!))
    }
    const rows: RowRef[] = []
    const byKey = new Map<string, RowRef>()
    let merged = 0
    let unmapped = 0
    for (const { columns } of files) {
      const { uf, codigo, tipo, vigenciaInicio, vigenciaFim } = columns
      for (let row = 0; row < codigo!.length; row++) {
        if (!(tipo![row]! in erpProfile.tipos)) {
          unmapped++
          continue
        }
        const ref = { columns, row }
        if (codesWithEx.has(codigo![row]!)) {
          const key = `${uf![row]}|${codigo![row]}|${tipo![row]}|${vigenciaInicio![row]}|${vigenciaFim![row]}`
          const existing = byKey.get(key)
          if (existing) {
            merged++
            Object.assign(existing, ref)
            continue
          }
          byKey.set(key, ref)
        }
        rows.push(ref)
      }
    }
    return { records: rows.length, merged, unmapped, rows }
  }

  /** Arquivos com erro ficam de fora e são informados em `skipped`. */
  export(mode: ExportMode, fileName: string): ExportResult {
    const exportable = this.exportable()
    if (exportable.length === 0) throw new Error('Nenhum arquivo está pronto para exportar.')
    const versions = new Set(exportable.flatMap((file) => [...new Set(file.columns.versao)]))
    if (versions.size > 1 || versions.has('')) {
      throw new Error('O arquivo do ERP leva uma única versão. Remova ou corrija as demais.')
    }
    if (!/^[^\\/:*?"<>|]+$/.test(fileName)) {
      throw new Error('Informe um nome de arquivo sem \\ / : * ? " < > |')
    }
    const bytes = strToU8(insertStatements(this.output.rows)) as Uint8Array<ArrayBuffer>
    const base = { exported: exportable.length, skipped: this.skipped() }
    if (mode === 'arquivo') return { ...base, fileName, bytes }
    return {
      ...base,
      fileName: `${fileName.replace(/\.[^.]*$/, '')}.zip`,
      bytes: zipSync({ [fileName]: bytes }, { level: 6 }),
    }
  }

  /** `createdAt` já deve vir formatado no fuso do usuário. */
  report(createdAt: string): ExportResult {
    const exportable = this.exportable()
    const text = buildReport({
      createdAt,
      exported: exportable.map((file) => ({
        name: file.name,
        ufs: unique(file.columns.uf!),
        rows: file.lines.length,
      })),
      skipped: this.skipped(),
      output: this.output,
      rules: this.rules.map((rule, i) => ({
        description: describeRule(rule),
        effect: this.effects[i]!,
      })),
    })
    return {
      fileName: 'relatorio-alteracoes.txt',
      // Com BOM, para o Bloco de Notas reconhecer a acentuação em qualquer Windows.
      bytes: strToU8(`\ufeff${text}`) as Uint8Array<ArrayBuffer>,
      exported: exportable.length,
      skipped: this.skipped(),
    }
  }

  private exportable(): BatchFile[] {
    return this.ready().filter((file) => file.errors === 0)
  }

  private skipped(): { name: string; reason: string }[] {
    return this.files
      .filter((file) => file.status !== 'pronto' || file.errors > 0)
      .map((file) => ({
        name: file.name,
        reason: file.status === 'pronto' ? 'Tem erros de validação.' : file.reason,
      }))
  }

  private ready(): BatchFile[] {
    return this.files.filter((file) => file.status === 'pronto')
  }

  private file(id: string): BatchFile {
    const file = this.files.find((item) => item.id === id)
    if (!file) throw new Error('Arquivo não encontrado no lote.')
    return file
  }

  /** Posições com alguma célula alterada, calculadas uma vez por atualização. */
  private changedRows(file: BatchFile): number[] {
    const cached = this.changedIndex.get(file.id)
    if (cached) return cached
    const touched = touchedColumns(file)
    const rows: number[] = []
    if (touched.length > 0) {
      for (let i = 0; i < file.lines.length; i++) {
        if (touched.some((c) => file.columns[c]![i] !== file.original[c]![i])) rows.push(i)
      }
    }
    this.changedIndex.set(file.id, rows)
    return rows
  }
}

function touchedColumns(file: BatchFile): ColumnId[] {
  return Object.keys(file.columns).filter((c) => file.columns[c] !== file.original[c])
}

/** Problemas sem linha específica (coluna ausente, por exemplo) contam como um. */
function countLines(issues: Issue[], severity: Severity): number {
  return issues
    .filter((issue) => issue.severity === severity)
    .reduce((sum, issue) => sum + Math.max(1, issue.count), 0)
}

function rowView(file: BatchFile, row: number): RowView {
  const values: Record<ColumnId, string> = {}
  const changed: Record<ColumnId, string> = {}
  for (const column of Object.keys(file.columns)) {
    values[column] = file.columns[column]![row]!
    const original = file.original[column]![row]!
    if (values[column] !== original) changed[column] = original
  }
  return { fileId: file.id, fileName: file.name, line: file.lines[row]!, values, changed }
}

function summarizeFile(file: BatchFile): FileSummary {
  const lists = new Map<string, ListInfo>()
  const { versao = [], chave = [], vigenciaInicio = [], vigenciaFim = [] } = file.columns
  for (let i = 0; i < vigenciaInicio.length; i++) {
    const key = `${vigenciaInicio[i]}|${vigenciaFim[i]}|${versao[i]}|${chave[i]}`
    const entry = lists.get(key)
    if (entry) entry.rows++
    else {
      lists.set(key, {
        versao: versao[i]!,
        chave: chave[i]!,
        start: vigenciaInicio[i]!,
        end: vigenciaFim[i]!,
        rows: 1,
      })
    }
  }
  const { pending } = file
  return {
    id: file.id,
    name: file.name,
    status: file.status,
    reason: file.reason,
    uf: file.uf,
    hasUfColumn: file.hasUfColumn,
    ufs: unique(file.columns.uf ?? []),
    rows: file.lines.length,
    versions: unique(file.columns.versao ?? []),
    lists: [...lists.values()].sort((a, b) => b.rows - a.rows),
    errors: file.errors,
    warnings: file.warnings,
    sheet: file.sheet,
    otherSheets: file.otherSheets,
    extraColumns: Object.keys(file.columns)
      .filter((column) => column.startsWith(EXTRA_PREFIX))
      .map((column) => column.slice(EXTRA_PREFIX.length)),
    mapping: pending && {
      header: pending.table.rows[pending.headerIndex]!.map(cellText),
      current: pending.mapping,
      missing: missingRequired(pending.mapping),
    },
  }
}
