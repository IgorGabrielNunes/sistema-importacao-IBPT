<script setup lang="ts">
import { ref } from 'vue'
import { plural } from '../lib/format'
import { useBatch } from '../stores/batch'
import IssuesTable from './IssuesTable.vue'
import RowsTable from './RowsTable.vue'

const batch = useBatch()
const tab = ref<'problemas' | 'dados'>('problemas')
const tabs = [
  { id: 'problemas', label: 'Problemas' },
  { id: 'dados', label: 'Dados' },
] as const
</script>

<template>
  <section aria-labelledby="titulo-revisar">
    <div class="mb-3 flex flex-wrap items-center gap-x-6 gap-y-2">
      <h2 id="titulo-revisar" class="text-lg font-bold">Revisar</h2>
      <div role="tablist" class="flex rounded-md bg-panel p-1">
        <button
          v-for="item in tabs"
          :key="item.id"
          role="tab"
          :aria-selected="tab === item.id"
          class="cursor-pointer rounded px-4 py-1.5 font-medium"
          :class="tab === item.id ? 'bg-white shadow-sm' : 'text-soft hover:text-ink'"
          @click="tab = item.id"
        >
          {{ item.label }}
        </button>
      </div>
      <ul class="num flex flex-wrap gap-x-4 text-sm text-soft">
        <li :class="batch.summary!.errors > 0 && 'font-semibold text-erro'">
          {{ plural(batch.summary!.errors, 'erro', 'erros') }}
        </li>
        <li :class="batch.summary!.warnings > 0 && 'text-aviso'">
          {{ plural(batch.summary!.warnings, 'aviso', 'avisos') }}
        </li>
        <li>{{ plural(batch.summary!.changedRows, 'linha alterada', 'linhas alteradas') }}</li>
      </ul>
    </div>
    <IssuesTable v-if="tab === 'problemas'" />
    <RowsTable v-else />
  </section>
</template>
