<script setup lang="ts">
import { FIELD_DEFS, columnLabel, isField, type ColumnId } from '@ibpt/core'
import { computed, reactive } from 'vue'
import { cell } from '../lib/format'
import { useBatch } from '../stores/batch'
import { call } from '../worker/client'
import VirtualTable from './VirtualTable.vue'

const batch = useBatch()
const filter = reactive({ fileId: '', onlyChanged: false })

const WIDTHS: Partial<Record<ColumnId, number>> = {
  uf: 56,
  codigo: 108,
  ex: 56,
  tipo: 64,
  descricao: 340,
  chave: 96,
  versao: 88,
  fonte: 220,
}
const width = (column: ColumnId) => WIDTHS[column] ?? 132
const isNumber = (column: ColumnId) => isField(column) && FIELD_DEFS[column].type === 'decimal'

// Vigências antes da descrição, para que a alteração mais comum apareça sem rolar para o lado.
const LEADING = ['uf', 'codigo', 'ex', 'tipo', 'vigenciaInicio', 'vigenciaFim']
const columns = computed(() => [
  ...LEADING,
  ...batch.summary!.columns.filter((column) => !LEADING.includes(column)),
])
const template = computed(() => ['76px', ...columns.value.map((c) => `${width(c)}px`)].join(' '))
const minWidth = computed(() => columns.value.reduce((sum, c) => sum + width(c), 76))

const load = computed(() => {
  void batch.version // Recarrega quando o lote muda.
  const query = { fileId: filter.fileId || undefined, onlyChanged: filter.onlyChanged }
  return async (offset: number, limit: number) => {
    const { total, rows } = await call('rows', query, offset, limit)
    return { total, items: rows }
  }
})
</script>

<template>
  <div class="mb-3 flex flex-wrap items-center gap-x-6 gap-y-3">
    <select v-model="filter.fileId" class="field max-w-md" aria-label="Arquivo">
      <option value="">Todos os arquivos</option>
      <option v-for="file in batch.ready" :key="file.id" :value="file.id">{{ file.name }}</option>
    </select>
    <label class="flex min-h-10 cursor-pointer items-center gap-2">
      <input v-model="filter.onlyChanged" type="checkbox" class="size-4 accent-brand-ink" />
      Só linhas alteradas
    </label>
  </div>
  <VirtualTable
    label="Dados"
    :template="template"
    :min-width="minWidth"
    :row-height="32"
    :load="load"
    empty="Nenhuma linha para mostrar."
  >
    <template #head>
      <span role="columnheader" class="text-right">Linha</span>
      <span
        v-for="column in columns"
        :key="column"
        role="columnheader"
        :class="isNumber(column) && 'text-right'"
        :title="columnLabel(column)"
      >
        {{ columnLabel(column) }}
      </span>
    </template>
    <template #row="{ item }">
      <span role="cell" class="num text-right text-soft" :title="item.fileName">{{
        item.line
      }}</span>
      <span
        v-for="column in columns"
        :key="column"
        role="cell"
        class="num leading-[31px]"
        :class="[
          isNumber(column) && 'text-right',
          item.changed[column] !== undefined && 'bg-mark font-medium',
        ]"
        :title="
          item.changed[column] !== undefined
            ? `Antes: ${cell(column, item.changed[column]!) || '(vazio)'}`
            : item.values[column]
        "
      >
        {{ cell(column, item.values[column] ?? '') }}
      </span>
    </template>
  </VirtualTable>
</template>
