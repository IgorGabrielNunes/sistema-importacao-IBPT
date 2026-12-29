<script setup lang="ts">
import { defaultFileName, type ExportMode } from '@ibpt/core'
import { computed, ref, watch } from 'vue'
import tiao from '../assets/tiao-joinha.png'
import { plural } from '../lib/format'
import { useBatch } from '../stores/batch'
import ImportRoutine from './ImportRoutine.vue'

const batch = useBatch()
const mode = ref<ExportMode>('arquivo')
const name = ref('')
const extension = ref('')
const done = ref('')

const blocked = computed(() => batch.ready.filter((file) => file.errors > 0))
const pending = computed(
  () => batch.summary!.files.filter((f) => f.status === 'mapear' || f.status === 'falha').length,
)
const output = computed(() => batch.summary!.output)

const versions = computed(() => [...new Set(batch.exportable.flatMap((file) => file.versions))])
const standard = computed(() =>
  versions.value.length === 1 ? defaultFileName(versions.value[0]!) : '',
)
const fileName = computed(() => {
  const suffix = extension.value.trim().replace(/^\.+/, '')
  return name.value.trim() + (suffix && `.${suffix}`)
})

function useStandard() {
  const dot = standard.value.lastIndexOf('.')
  name.value = standard.value.slice(0, Math.max(dot, 0))
  extension.value = standard.value.slice(dot + 1)
}
watch(standard, useStandard, { immediate: true })
watch([() => batch.version, fileName, mode], () => (done.value = ''))

async function exportFile() {
  const result = await batch.exportFile(mode.value, fileName.value)
  if (result) done.value = `${result.fileName} gerado.`
}
</script>

<template>
  <section aria-labelledby="titulo-exportar">
    <h2 id="titulo-exportar" class="mb-3 text-lg font-bold">Exportar</h2>
    <p class="num">
      {{ plural(output.records, 'comando insert', 'comandos insert') }} de
      {{ plural(batch.exportable.length, 'arquivo', 'arquivos') }}, em um único arquivo.
    </p>
    <p v-if="output.merged" class="num mt-2 text-sm text-soft">
      {{ plural(output.merged, 'linha com EX regravou', 'linhas com EX regravaram') }} o mesmo
      código: a tabela do ERP não tem EX, então vale a última linha, como na carga atual.
    </p>
    <p v-if="output.unmapped" class="num mt-2 text-erro" data-testid="sem-tipo">
      {{ plural(output.unmapped, 'linha', 'linhas') }} de NBS e serviços ficam de fora: falta
      definir o valor de e146Tipo para elas.
    </p>
    <p v-if="versions.length > 1" class="mt-2 text-erro">
      Há mais de uma versão ({{ versions.join(', ') }}). O arquivo do ERP leva uma só: remova as
      demais.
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

    <div class="mt-4 grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
      <label>
        <span class="label">Nome do arquivo</span>
        <input v-model="name" class="field" autocomplete="off" spellcheck="false" />
      </label>
      <label>
        <span class="label">Extensão</span>
        <input v-model="extension" class="field" autocomplete="off" spellcheck="false" />
      </label>
    </div>
    <p v-if="standard && fileName !== standard" class="mt-2 text-sm text-aviso">
      O ERP só importa sozinho o arquivo com o nome
      <span class="inline-block">{{ standard }}</span>.
      <button class="link" @click="useStandard">Usar nome padrão</button>
    </p>

    <label class="mt-2 flex min-h-9 cursor-pointer items-center gap-2">
      <input
        v-model="mode"
        type="checkbox"
        true-value="zip"
        false-value="arquivo"
        class="size-4 accent-brand-ink"
      />
      Compactar em ZIP, para anexar no protocolo
    </label>

    <button
      class="btn btn-primary mt-3 w-full"
      :disabled="batch.busy || !output.records || versions.length !== 1 || !name.trim()"
      @click="exportFile"
    >
      {{ mode === 'zip' ? 'Baixar ZIP' : 'Baixar arquivo do ERP' }}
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
    <ImportRoutine v-if="versions.length === 1" class="mt-6" />
  </section>
</template>
