<script setup lang="ts">
import { UFS, type FileSummary } from '@ibpt/core'
import { computed, shallowRef } from 'vue'
import { date, number, plural } from '../lib/format'
import { useBatch } from '../stores/batch'
import MappingDialog from './MappingDialog.vue'

const batch = useBatch()
const mapping = shallowRef<FileSummary | null>(null)

const files = computed(() => batch.summary?.files ?? [])
// Os que pedem ação do usuário vêm primeiro.
const listed = computed(() => [
  ...files.value.filter((f) => f.status === 'mapear' || f.status === 'falha'),
  ...batch.ready,
])
const ignored = computed(() => files.value.filter((f) => f.status === 'ignorado'))

function validity(file: FileSummary): string {
  const [first, ...others] = file.validity
  if (!first) return ''
  const text = `${date(first.start) || '?'} a ${date(first.end) || '?'}`
  return others.length ? `${text} (+${others.length})` : text
}

function notes(file: FileSummary): string {
  const parts: string[] = []
  if (file.sheet) parts.push(`Aba lida: ${file.sheet}`)
  if (file.otherSheets.length) parts.push(`Abas não lidas: ${file.otherSheets.join(', ')}`)
  if (file.extraColumns.length) parts.push(`Colunas extras: ${file.extraColumns.join(', ')}`)
  return parts.join('. ')
}
</script>

<template>
  <div class="max-h-[340px] overflow-auto rounded-md border border-line">
    <table class="w-full min-w-[760px] text-left text-sm">
      <thead class="sticky top-0 z-10 bg-panel">
        <tr class="*:px-3 *:py-2 *:font-semibold">
          <th>Arquivo</th>
          <th>UF</th>
          <th class="text-right">Linhas</th>
          <th>Versão</th>
          <th>Vigência</th>
          <th class="text-right">Erros</th>
          <th class="text-right">Avisos</th>
          <th><span class="sr-only">Remover</span></th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="file in listed"
          :key="file.id"
          class="border-t border-line align-top *:px-3 *:py-2"
          data-testid="arquivo"
        >
          <td class="max-w-[320px]">
            <span class="break-words">{{ file.name }}</span>
            <span v-if="notes(file)" class="block text-soft">{{ notes(file) }}</span>
          </td>
          <td>
            <span v-if="file.hasUfColumn">{{ file.ufs.join(', ') }}</span>
            <select
              v-else
              :value="file.uf"
              :disabled="batch.busy"
              :aria-label="`UF de ${file.name}`"
              class="-my-0.5 rounded border border-line bg-white py-0.5 pl-1"
              :class="!file.uf && 'border-erro'"
              @change="batch.setUf(file.id, ($event.target as HTMLSelectElement).value)"
            >
              <option value="" disabled>?</option>
              <option v-for="uf in UFS" :key="uf">{{ uf }}</option>
            </select>
          </td>
          <template v-if="file.status === 'pronto'">
            <td class="num text-right">{{ number(file.rows) }}</td>
            <td>{{ file.versions.join(', ') }}</td>
            <td class="num whitespace-nowrap">{{ validity(file) }}</td>
            <td class="num text-right" :class="file.errors > 0 && 'font-semibold text-erro'">
              {{ number(file.errors) }}
            </td>
            <td class="num text-right" :class="file.warnings > 0 && 'text-aviso'">
              {{ number(file.warnings) }}
            </td>
          </template>
          <td v-else colspan="5" class="text-erro">
            {{ file.reason }}
            <button v-if="file.mapping" class="link ml-1" @click="mapping = file">
              Associar colunas
            </button>
          </td>
          <td class="text-right">
            <button
              class="cursor-pointer text-soft hover:text-erro"
              :disabled="batch.busy"
              :aria-label="`Remover ${file.name}`"
              @click="batch.removeFile(file.id)"
            >
              Remover
            </button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>

  <details v-if="ignored.length" class="mt-3 text-sm">
    <summary class="cursor-pointer text-soft">
      {{ plural(ignored.length, 'arquivo ignorado', 'arquivos ignorados') }}
    </summary>
    <ul class="mt-2 max-h-56 space-y-1 overflow-auto pl-4">
      <li v-for="file in ignored" :key="file.id">
        {{ file.name }} <span class="text-soft">{{ file.reason }}</span>
      </li>
    </ul>
  </details>

  <MappingDialog v-if="mapping" :file="mapping" @close="mapping = null" />
</template>
