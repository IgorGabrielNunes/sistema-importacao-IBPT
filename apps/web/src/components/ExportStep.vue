<script setup lang="ts">
import type { ExportMode } from '@ibpt/core'
import { computed, ref, watch } from 'vue'
import tiao from '../assets/tiao-joinha.png'
import { plural } from '../lib/format'
import { useBatch } from '../stores/batch'

const batch = useBatch()
const mode = ref<ExportMode>('zip')
const done = ref('')

const blocked = computed(() => batch.ready.filter((file) => file.errors > 0))
const pending = computed(
  () => batch.summary!.files.filter((f) => f.status === 'mapear' || f.status === 'falha').length,
)
const rows = computed(() => batch.exportable.reduce((sum, file) => sum + file.rows, 0))

watch(
  () => batch.version,
  () => (done.value = ''),
)

async function exportFiles() {
  const result = await batch.exportFiles(mode.value)
  if (result) done.value = `${result.fileName} gerado.`
}
</script>

<template>
  <section aria-labelledby="titulo-exportar">
    <h2 id="titulo-exportar" class="mb-3 text-lg font-bold">Exportar</h2>
    <p class="num">
      {{ plural(batch.exportable.length, 'arquivo', 'arquivos') }} e
      {{ plural(rows, 'linha', 'linhas') }} prontos para exportar.
    </p>
    <div v-if="blocked.length" class="mt-2 text-erro">
      <p>{{ plural(blocked.length, 'arquivo fica', 'arquivos ficam') }} de fora por ter erros:</p>
      <ul class="mt-1 max-h-32 list-disc overflow-auto pl-5 text-sm">
        <li v-for="file in blocked" :key="file.id" class="break-words">{{ file.name }}</li>
      </ul>
    </div>
    <p v-if="pending" class="mt-2 text-erro">
      {{ plural(pending, 'arquivo não foi lido', 'arquivos não foram lidos') }}. Veja em Importar.
    </p>

    <fieldset class="mt-3">
      <legend class="sr-only">Formato</legend>
      <label class="flex min-h-9 cursor-pointer items-center gap-2">
        <input v-model="mode" type="radio" value="zip" class="size-4 accent-brand-ink" />
        Um CSV por UF, em ZIP
      </label>
      <label class="flex min-h-9 cursor-pointer items-center gap-2">
        <input v-model="mode" type="radio" value="unico" class="size-4 accent-brand-ink" />
        Um CSV único, com todas as UFs
      </label>
    </fieldset>

    <button
      class="btn btn-primary mt-3 w-full"
      :disabled="batch.busy || !batch.exportable.length"
      @click="exportFiles"
    >
      {{ mode === 'zip' ? 'Baixar ZIP' : 'Baixar CSV' }}
    </button>
    <button
      class="btn mt-2 w-full"
      :disabled="batch.busy || !batch.exportable.length"
      @click="batch.exportReport()"
    >
      Baixar relatório das alterações
    </button>
    <div v-if="done" role="status" class="mt-4 flex items-center gap-4 rounded-lg bg-panel p-4">
      <img :src="tiao" alt="" width="63" height="71" />
      <p class="min-w-0 break-words"><strong class="block">Tudo certo!</strong>{{ done }}</p>
    </div>
  </section>
</template>
