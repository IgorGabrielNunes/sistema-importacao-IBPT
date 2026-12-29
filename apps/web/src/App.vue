<script setup lang="ts">
import { computed } from 'vue'
import logoWhite from './assets/aliare-solution-branca.png'
import logo from './assets/aliare-solution.png'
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
  <header class="sticky top-0 z-30 border-b-4 border-brand bg-black text-white">
    <div
      class="mx-auto flex max-w-[1560px] flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3 lg:px-8"
    >
      <img :src="logoWhite" alt="Aliare | Solution ERP" class="h-8 w-auto sm:h-9" />
      <h1 class="text-lg font-bold">Conversor IBPT</h1>
      <nav
        v-if="steps.length"
        aria-label="Etapas"
        class="hidden flex-wrap gap-x-7 gap-y-1 md:flex lg:ml-auto"
      >
        <a
          v-for="step in steps"
          :key="step.id"
          :href="`#${step.id}`"
          class="group text-sm focus-visible:outline-white"
        >
          <span class="font-semibold group-hover:underline">{{ step.label }}</span>
          <span class="num ml-1.5 text-brand">{{ step.detail }}</span>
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
    class="mx-auto w-full max-w-[1560px] px-4 py-6 lg:px-8"
    :class="
      hasData &&
      'grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-9 xl:grid-cols-[minmax(0,1fr)_400px]'
    "
  >
    <div class="contents xl:block xl:min-w-0 xl:space-y-9">
      <ImportStep id="importar" />
      <ReviewStep v-if="hasData" id="revisar" />
    </div>
    <aside v-if="hasData" class="min-w-0 space-y-9 xl:sticky xl:top-[88px] xl:self-start">
      <EditStep id="alterar" />
      <ExportStep id="exportar" />
    </aside>
  </main>

  <footer class="mt-auto border-t border-line">
    <div
      class="mx-auto flex max-w-[1560px] flex-wrap items-center justify-between gap-x-8 gap-y-3 px-4 py-5 text-sm text-soft lg:px-8"
    >
      <img :src="logo" alt="Aliare | Solution ERP" class="h-7 w-auto" />
      <p>Os arquivos são processados neste computador e não são enviados.</p>
    </div>
  </footer>
</template>
