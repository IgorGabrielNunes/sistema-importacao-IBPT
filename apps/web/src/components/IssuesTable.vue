<script setup lang="ts">
import { columnLabel, type Severity } from '@ibpt/core'
import { computed, reactive } from 'vue'
import tiao from '../assets/tiao-joinha.png'
import { cell, lineRanges, number } from '../lib/format'
import { useBatch } from '../stores/batch'
import { call } from '../worker/client'
import VirtualTable from './VirtualTable.vue'

const batch = useBatch()
const filter = reactive({ severity: '' as Severity | '', fileId: '', text: '' })

/** Só comemora quando o lote está limpo de fato, não quando o filtro esconde tudo. */
const isUnfiltered = computed(() => !filter.severity && !filter.fileId && !filter.text)

const load = computed(() => {
  void batch.version // Recarrega quando o lote muda.
  const query = {
    severity: filter.severity || undefined,
    fileId: filter.fileId || undefined,
    text: filter.text,
  }
  return async (offset: number, limit: number) => {
    const { total, issues } = await call('issues', query, offset, limit)
    return { total, items: issues }
  }
})
</script>

<template>
  <div class="mb-3 grid gap-3 sm:grid-cols-[150px_minmax(0,1fr)_minmax(0,1fr)]">
    <select v-model="filter.severity" class="field" aria-label="Gravidade">
      <option value="">Erros e avisos</option>
      <option value="erro">Só erros</option>
      <option value="aviso">Só avisos</option>
    </select>
    <select v-model="filter.fileId" class="field" aria-label="Arquivo">
      <option value="">Todos os arquivos</option>
      <option v-for="file in batch.ready" :key="file.id" :value="file.id">{{ file.name }}</option>
    </select>
    <input
      v-model="filter.text"
      type="search"
      class="field"
      placeholder="Buscar valor, coluna ou mensagem"
      aria-label="Buscar nos problemas"
    />
  </div>
  <VirtualTable
    label="Problemas"
    template="80px minmax(170px, 1fr) 130px 80px 130px minmax(120px, .7fr) minmax(260px, 2fr)"
    :min-width="1040"
    :row-height="38"
    :load="load"
    empty="Nenhum problema encontrado."
  >
    <template v-if="isUnfiltered" #empty>
      <img :src="tiao" alt="" width="84" height="95" class="mx-auto mb-3" />
    </template>
    <template #head>
      <span role="columnheader">Tipo</span>
      <span role="columnheader">Arquivo</span>
      <span role="columnheader">Linhas</span>
      <span role="columnheader" class="text-right">Total</span>
      <span role="columnheader">Coluna</span>
      <span role="columnheader">Valor</span>
      <span role="columnheader">Problema</span>
    </template>
    <template #row="{ item }">
      <span
        role="cell"
        class="font-semibold"
        :class="item.severity === 'erro' ? 'text-erro' : 'text-aviso'"
      >
        {{ item.severity === 'erro' ? 'Erro' : 'Aviso' }}
      </span>
      <span role="cell" :title="item.fileName">{{ item.fileName }}</span>
      <span role="cell" class="num" :title="lineRanges(item.lines, 20)">
        {{ lineRanges(item.lines) }}
      </span>
      <span role="cell" class="num text-right">{{ item.count ? number(item.count) : '' }}</span>
      <span role="cell">{{ item.column ? columnLabel(item.column) : '' }}</span>
      <span role="cell" class="num" :title="item.value">
        {{ item.column ? cell(item.column, item.value) : item.value }}
      </span>
      <span role="cell" :title="item.message">{{ item.message }}</span>
    </template>
  </VirtualTable>
</template>
