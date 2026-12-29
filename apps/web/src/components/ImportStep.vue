<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { droppedFiles } from '../lib/files'
import { number, plural } from '../lib/format'
import { useBatch } from '../stores/batch'
import FilesTable from './FilesTable.vue'

const batch = useBatch()
const fileInput = useTemplateRef('fileInput')
const folderInput = useTemplateRef('folderInput')
const dragging = ref(false)

const empty = computed(() => !batch.summary?.files.length)
const percent = computed(() =>
  batch.progress ? Math.round((batch.progress.done / batch.progress.total) * 100) : 0,
)

function add(files: File[]) {
  if (files.length > 0 && !batch.busy) void batch.addFiles(files)
}

function onPick(event: Event) {
  const input = event.target as HTMLInputElement
  add([...(input.files ?? [])])
  // Permite escolher de novo os mesmos arquivos.
  input.value = ''
}

async function onDrop(event: DragEvent) {
  dragging.value = false
  if (event.dataTransfer) add(await droppedFiles(event.dataTransfer))
}
</script>

<template>
  <section aria-labelledby="titulo-importar">
    <div class="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
      <h2 id="titulo-importar" class="text-lg font-bold">Importar</h2>
      <button v-if="!empty" class="link text-sm" :disabled="batch.busy" @click="batch.clear()">
        Limpar tudo
      </button>
    </div>

    <div
      class="rounded-lg border-2 border-dashed transition-colors"
      :class="[
        dragging ? 'border-brand bg-brand/5' : 'border-line bg-panel',
        empty ? 'px-6 py-16 text-center' : 'px-5 py-4',
      ]"
      @dragover.prevent="dragging = true"
      @dragleave.prevent="dragging = false"
      @drop.prevent="onDrop"
    >
      <div v-if="batch.progress" role="status" class="mx-auto max-w-2xl text-left">
        <div class="flex justify-between gap-4">
          <span class="truncate">{{ batch.progress.name }}</span>
          <span class="num shrink-0 text-soft">
            {{ number(batch.progress.done) }} de {{ number(batch.progress.total) }}
          </span>
        </div>
        <div class="mt-2 h-2 overflow-hidden rounded-full bg-line">
          <div class="h-full bg-brand transition-[width]" :style="{ width: `${percent}%` }" />
        </div>
      </div>

      <div v-else :class="!empty && 'flex flex-wrap items-center justify-between gap-3'">
        <template v-if="empty">
          <p class="text-2xl font-bold">Solte aqui a pasta da tabela IBPT</p>
          <p class="mx-auto mt-2 max-w-xl text-soft">
            Arquivos .csv, .xlsx ou .xls, um por estado. Tudo é processado neste computador: nenhum
            arquivo é enviado.
          </p>
        </template>
        <p v-else class="text-soft">Solte mais arquivos aqui ou escolha:</p>
        <div class="flex flex-wrap gap-3" :class="empty && 'mt-6 justify-center'">
          <button
            class="btn"
            :class="empty && 'btn-primary'"
            :disabled="batch.busy"
            @click="folderInput?.click()"
          >
            Escolher pasta
          </button>
          <button class="btn" :disabled="batch.busy" @click="fileInput?.click()">
            Escolher arquivos
          </button>
        </div>
      </div>
      <input
        ref="fileInput"
        data-testid="arquivos"
        type="file"
        multiple
        accept=".csv,.xlsx,.xls"
        class="hidden"
        @change="onPick"
      />
      <input ref="folderInput" type="file" webkitdirectory class="hidden" @change="onPick" />
    </div>

    <template v-if="batch.summary && !empty">
      <p class="num mt-4 mb-2 text-soft">
        {{ plural(batch.ready.length, 'arquivo pronto', 'arquivos prontos') }},
        {{ plural(batch.summary.rows, 'linha', 'linhas') }}
      </p>
      <FilesTable />
    </template>
  </section>
</template>
