import type { ColumnId, Issue, Severity } from './model'

/** Acumula problemas de um arquivo, agrupando linhas com o mesmo código, coluna e valor. */
export class IssueCollector {
  private readonly groups = new Map<string, Issue>()

  constructor(
    private readonly fileId: string | null,
    private readonly fileName: string,
  ) {}

  add(
    severity: Severity,
    code: string,
    column: ColumnId | null,
    value: string,
    message: string,
    line?: number,
  ): void {
    const key = `${code}\u0000${column ?? ''}\u0000${value}`
    let issue = this.groups.get(key)
    if (!issue) {
      issue = {
        fileId: this.fileId,
        fileName: this.fileName,
        severity,
        code,
        column,
        value,
        message,
        count: 0,
        lines: [],
      }
      this.groups.set(key, issue)
    }
    if (line === undefined) return
    issue.count++
    const last = issue.lines.at(-1)
    if (last && last[1] === line - 1) last[1] = line
    else issue.lines.push([line, line])
  }

  list(): Issue[] {
    return [...this.groups.values()]
  }
}
