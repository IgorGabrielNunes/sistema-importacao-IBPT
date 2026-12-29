import { IssueCollector } from '../issues'
import { FIELD_DEFS, FIELDS, TIPO, UFS, type Columns, type Field, type Issue } from '../model'
import { CODE_LENGTH } from '../normalize/code'
import { isIsoDate } from '../normalize/date'
import { isDecimal } from '../normalize/decimal'
import { isUf } from '../normalize/uf'

export interface ValidatableFile {
  id: string
  name: string
  columns: Columns
  lines: number[]
}

const DECIMAL_FIELDS = FIELDS.filter((f) => FIELD_DEFS[f].type === 'decimal')
const DATE_FIELDS = FIELDS.filter((f) => FIELD_DEFS[f].type === 'data')
const TIPOS = new Set<string>(Object.values(TIPO))

function memoTest(test: (value: string) => boolean): (value: string) => boolean {
  const cache = new Map<string, boolean>()
  return (value) => {
    let ok = cache.get(value)
    if (ok === undefined) cache.set(value, (ok = test(value)))
    return ok
  }
}

const formatDate = (iso: string) => iso.split('-').reverse().join('/')

/**
 * Valida os valores atuais (já com as alterações em massa) de todos os arquivos.
 * `today` é a data civil do usuário, em `YYYY-MM-DD`.
 */
export function validate(files: ValidatableFile[], today: string): Map<string, Issue[]> {
  const validDate = memoTest(isIsoDate)
  const validDecimal = memoTest(isDecimal)
  /** Por UF, a primeira ocorrência de cada chave: índice do arquivo e linha. */
  const seen = new Map<string, Map<string, [number, number]>>()
  const result = new Map<string, Issue[]>()

  files.forEach((file, fileIndex) => {
    const issues = new IssueCollector(file.id, file.name)
    const cols = file.columns as Record<Field, string[]>
    const { lines } = file

    for (const field of FIELDS) {
      if (!FIELD_DEFS[field].required) continue
      const values = cols[field]
      for (let i = 0; i < values.length; i++) {
        if (values[i] === '') {
          issues.add('erro', 'obrigatorio-vazio', field, '', 'Campo obrigatório vazio.', lines[i])
        }
      }
    }

    for (const field of DATE_FIELDS) {
      const values = cols[field]
      for (let i = 0; i < values.length; i++) {
        const value = values[i]!
        if (value !== '' && !validDate(value)) {
          const message = 'Data inválida ou ambígua. Use DD/MM/AAAA ou AAAA-MM-DD.'
          issues.add('erro', 'data-invalida', field, value, message, lines[i])
        }
      }
    }

    for (const field of DECIMAL_FIELDS) {
      const values = cols[field]
      for (let i = 0; i < values.length; i++) {
        const value = values[i]!
        if (value === '') continue
        if (!validDecimal(value)) {
          issues.add('erro', 'decimal-invalido', field, value, 'Decimal inválido.', lines[i])
        } else if (value.length > 5 && Number(value) > 100) {
          const message =
            'Alíquota acima de 100%. Confira se o valor não está multiplicado por 100.'
          issues.add('aviso', 'aliquota-alta', field, value, message, lines[i])
        } else if (value.length - value.indexOf('.') > 3) {
          const message = 'Alíquota com mais de duas casas decimais.'
          issues.add('aviso', 'casas-decimais', field, value, message, lines[i])
        }
      }
    }

    const { uf, codigo, ex, tipo, vigenciaInicio, vigenciaFim } = cols
    for (let i = 0; i < codigo.length; i++) {
      const line = lines[i]!
      const code = codigo[i]!
      const kind = tipo[i]!
      const state = uf[i]!

      if (state !== '' && !isUf(state)) {
        issues.add('erro', 'uf-invalida', 'uf', state, 'UF inexistente.', line)
      }
      if (kind !== '' && !TIPOS.has(kind)) {
        const message = 'Tipo desconhecido. Use 0 (NCM), 1 (NBS) ou 2 (LC 116).'
        issues.add('erro', 'tipo-invalido', 'tipo', kind, message, line)
      }
      if (code !== '' && !/^\d+$/.test(code)) {
        issues.add('erro', 'codigo-invalido', 'codigo', code, 'O código deve ter só dígitos.', line)
      } else if (code !== '' && CODE_LENGTH[kind] && code.length !== CODE_LENGTH[kind]) {
        const expected = CODE_LENGTH[kind]
        if (kind === TIPO.NCM) {
          const message = `NCM com ${code.length} dígitos; o esperado são ${expected}.`
          issues.add('erro', 'codigo-invalido', 'codigo', code, message, line)
        } else {
          const message = `Código com ${code.length} dígitos; o usual para o tipo ${kind} são ${expected}.`
          issues.add('aviso', 'codigo-tamanho', 'codigo', code, message, line)
        }
      }
      if (ex[i] !== '' && !/^\d{2}$/.test(ex[i]!)) {
        issues.add('erro', 'ex-invalido', 'ex', ex[i]!, 'O EX deve ter dois dígitos.', line)
      }

      const start = vigenciaInicio[i]!
      const end = vigenciaFim[i]!
      if (validDate(end)) {
        if (validDate(start) && end < start) {
          const message = `Vigência final anterior à inicial (${formatDate(start)}).`
          issues.add('erro', 'vigencia-invertida', 'vigenciaFim', end, message, line)
        } else if (end < today) {
          issues.add(
            'aviso',
            'vigencia-vencida',
            'vigenciaFim',
            end,
            'Vigência final vencida.',
            line,
          )
        }
      }

      let keys = seen.get(state)
      if (!keys) seen.set(state, (keys = new Map()))
      const key = `${code}|${ex[i]}|${kind}`
      const first = keys.get(key)
      if (first === undefined) {
        keys.set(key, [fileIndex, line])
      } else {
        const where = first[0] === fileIndex ? '' : ` de ${files[first[0]]!.name}`
        const message = `Chave UF + código + EX + tipo repetida. Já aparece na linha ${first[1]}${where}.`
        const shown = [state, code, ex[i], kind].join(' / ')
        issues.add('erro', 'chave-duplicada', 'codigo', shown, message, line)
      }
    }
    result.set(file.id, issues.list())
  })
  return result
}

/** Avisos que dependem do conjunto de arquivos. */
export function validateBatch(files: ValidatableFile[]): Issue[] {
  const issues = new IssueCollector(null, 'Lote')
  if (files.length === 0) return []

  const versions = new Set(files.flatMap((f) => [...new Set(f.columns.versao)]).filter(Boolean))
  if (versions.size > 1) {
    const value = [...versions].sort().join(', ')
    issues.add('aviso', 'versoes-diferentes', 'versao', value, 'Há mais de uma versão no lote.')
  }

  const filesByUf = new Map<string, string[]>()
  for (const file of files) {
    for (const uf of new Set(file.columns.uf)) {
      filesByUf.set(uf, [...(filesByUf.get(uf) ?? []), file.name])
    }
  }
  for (const [uf, names] of filesByUf) {
    if (uf === '' || names.length < 2) continue
    issues.add(
      'aviso',
      'uf-repetida',
      'uf',
      uf,
      `UF presente em mais de um arquivo: ${names.join(', ')}.`,
    )
  }
  const missing = UFS.filter((uf) => !filesByUf.has(uf))
  if (missing.length > 0) {
    issues.add('aviso', 'uf-ausente', 'uf', missing.join(', '), 'UFs ausentes no lote.')
  }
  return issues.list()
}
