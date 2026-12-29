import type {
  BatchSummary,
  ExportMode,
  ExportResult,
  Issue,
  IssueFilter,
  Mapping,
  RowFilter,
  RowView,
  RuleInput,
  RulePreview,
} from '@ibpt/core'

/** Operações do worker. Os dados completos ficam lá; aqui só passam resumos e páginas. */
export interface WorkerApi {
  addFiles(files: File[]): BatchSummary
  removeFile(id: string): BatchSummary
  setUf(id: string, uf: string): BatchSummary
  setMapping(id: string, mapping: Mapping): BatchSummary
  previewRule(rule: RuleInput): RulePreview
  addRule(rule: RuleInput): BatchSummary
  removeRule(id: string): BatchSummary
  undo(): BatchSummary
  clear(): BatchSummary
  rows(filter: RowFilter, offset: number, limit: number): { total: number; rows: RowView[] }
  issues(filter: IssueFilter, offset: number, limit: number): { total: number; issues: Issue[] }
  export(mode: ExportMode, fileName: string): ExportResult
  report(createdAt: string): ExportResult
}

export type Method = keyof WorkerApi

export interface Request {
  id: number
  method: Method
  args: unknown[]
}

export type Response =
  | { id: number; ok: true; result: unknown }
  | { id: number; ok: false; error: string }
  /** Início da leitura de um arquivo; `done` é a quantidade já concluída. */
  | { progress: { done: number; total: number; name: string } }
