<script setup lang="ts">
import { computed } from 'vue'
import EditStep from './components/EditStep.vue'
import ExportStep from './components/ExportStep.vue'
import ImportStep from './components/ImportStep.vue'
import ReviewStep from './components/ReviewStep.vue'
import { plural } from './lib/format'
import { useBatch } from './stores/batch'

const batch = useBatch()
const hasData = computed(() => batch.ready.length > 0)

const steps = computed(() => {
  const summary = batch.summary
  if (!summary || !hasData.value) return []
  return [
    {
      id: 'importar',
      label: 'Importar',
      detail: plural(batch.ready.length, 'arquivo', 'arquivos'),
    },
    { id: 'revisar', label: 'Revisar', detail: plural(summary.errors, 'erro', 'erros') },
    { id: 'alterar', label: 'Alterar', detail: plural(summary.rules.length, 'regra', 'regras') },
    {
      id: 'exportar',
      label: 'Exportar',
      detail: plural(batch.exportable.length, 'pronto', 'prontos'),
    },
  ]
})
</script>

<template>
  <header class="bg-brand text-white">
    <div
      class="mx-auto flex max-w-[1560px] flex-wrap items-center gap-x-10 gap-y-2 px-4 py-3 lg:px-8"
    >
      <h1 class="text-xl font-bold">Conversor IBPT</h1>
      <nav v-if="steps.length" aria-label="Etapas" class="flex flex-wrap gap-x-7 gap-y-1">
        <a
          v-for="step in steps"
          :key="step.id"
          :href="`#${step.id}`"
          class="group text-sm focus-visible:outline-white"
        >
          <span class="font-semibold group-hover:underline">{{ step.label }}</span>
          <span class="num ml-1.5 text-white/75">{{ step.detail }}</span>
        </a>
      </nav>
    </div>
  </header>

  <p
    v-if="batch.error"
    role="alert"
    class="flex items-start justify-between gap-4 bg-erro px-4 py-2.5 text-white lg:px-8"
  >
    {{ batch.error }}
    <button class="cursor-pointer font-semibold underline" @click="batch.error = ''">Fechar</button>
  </p>

  <main
    class="mx-auto max-w-[1560px] px-4 py-6 lg:px-8"
    :class="
      hasData &&
      'grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-9 xl:grid-cols-[minmax(0,1fr)_400px]'
    "
  >
    <div class="contents xl:block xl:min-w-0 xl:space-y-9">
      <ImportStep id="importar" />
      <ReviewStep v-if="hasData" id="revisar" />
    </div>
    <aside v-if="hasData" class="min-w-0 space-y-9 xl:sticky xl:top-6 xl:self-start">
      <EditStep id="alterar" />
      <ExportStep id="exportar" />
    </aside>
  </main>
</template>
