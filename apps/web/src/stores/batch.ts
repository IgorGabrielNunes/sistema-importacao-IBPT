import type { BatchSummary, ExportMode, Mapping, RuleInput } from '@ibpt/core'
import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { download } from '../lib/files'
import { call, onProgress, type Progress } from '../worker/client'

export const useBatch = defineStore('batch', () => {
  // shallowRef: só a troca do resumo é observada, nunca o conteúdo.
  const summary = shallowRef<BatchSummary | null>(null)
  /** Muda a cada atualização do lote; as tabelas recarregam por ela. */
  const version = ref(0)
  const progress = shallowRef<Progress | null>(null)
  const busy = ref(false)
  const error = ref('')

  const ready = computed(() => summary.value?.files.filter((f) => f.status === 'pronto') ?? [])
  const exportable = computed(() => ready.value.filter((f) => f.errors === 0))

  onProgress((value) => (progress.value = value))

  async function run<T>(action: () => Promise<T>): Promise<T | undefined> {
    busy.value = true
    error.value = ''
    try {
      return await action()
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e)
      return undefined
    } finally {
      busy.value = false
      progress.value = null
    }
  }

  async function update(action: () => Promise<BatchSummary>): Promise<boolean> {
    const result = await run(action)
    if (!result) return false
    summary.value = result
    version.value++
    return true
  }

  async function save(action: () => ReturnType<typeof call<'export'>>) {
    const result = await run(action)
    if (result) download(result.fileName, result.bytes)
    return result
  }

  return {
    summary,
    version,
    progress,
    busy,
    error,
    ready,
    exportable,
    addFiles: (files: File[]) => update(() => call('addFiles', files)),
    removeFile: (id: string) => update(() => call('removeFile', id)),
    setUf: (id: string, uf: string) => update(() => call('setUf', id, uf)),
    setMapping: (id: string, mapping: Mapping) => update(() => call('setMapping', id, mapping)),
    addRule: (rule: RuleInput) => update(() => call('addRule', rule)),
    removeRule: (id: string) => update(() => call('removeRule', id)),
    undo: () => update(() => call('undo')),
    clear: () => update(() => call('clear')),
    exportFile: (mode: ExportMode, fileName: string) => save(() => call('export', mode, fileName)),
    exportReport: () => save(() => call('report', new Date().toLocaleString('pt-BR'))),
  }
})
