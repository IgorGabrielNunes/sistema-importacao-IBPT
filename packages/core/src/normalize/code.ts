import { TIPO } from '../model'

/** Tamanhos medidos nos arquivos oficiais 26.2.B e 26.2.D. */
export const CODE_LENGTH: Record<string, number> = {
  [TIPO.NCM]: 8,
  [TIPO.NBS]: 9,
  [TIPO.LC116]: 4,
}

/**
 * Restaura os zeros que o Excel remove. Só trata os casos que ocorrem de fato na tabela:
 * NCM de 7 dígitos, o NCM genérico `00000000` (vira `0`) e LC 116 de 3 dígitos.
 * Os demais tamanhos ficam como estão e são tratados na validação.
 */
export function restoreCode(code: string, tipo: string): string {
  if (tipo === TIPO.NCM && (/^\d{7}$/.test(code) || code === '0')) return code.padStart(8, '0')
  if (tipo === TIPO.LC116 && /^\d{3}$/.test(code)) return code.padStart(4, '0')
  return code
}

/** `ex` tem sempre dois dígitos nos arquivos oficiais; o Excel transforma `01` em `1`. */
export function restoreEx(ex: string): string {
  return /^\d$/.test(ex) ? `0${ex}` : ex
}
