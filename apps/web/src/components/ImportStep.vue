<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import tiao from '../assets/tiao-apontando.png'
import { droppedFiles } from '../lib/files'
import { plural } from '../lib/format'
import { useBatch } from '../stores/batch'
import FilesTable from './FilesTable.vue'
import ImportProgress from './ImportProgress.vue'

const batch = useBatch()
const fileInput = useTemplateRef('fileInput')
const folderInput = useTemplateRef('folderInput')
const dragging = ref(false)

const empty = computed(() => !batch.summary?.files.length)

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
        empty ? 'border-brand bg-black px-6 py-14 text-white sm:py-20' : 'px-5 py-4',
        empty && dragging && 'border-solid',
        !empty && (dragging ? 'border-brand bg-brand/10' : 'border-line bg-panel'),
      ]"
      @dragover.prevent="dragging = true"
      @dragleave.prevent="dragging = false"
      @drop.prevent="onDrop"
    >
      <div
        v-if="empty"
        class="mx-auto flex max-w-4xl flex-col-reverse items-center gap-x-14 gap-y-8 sm:flex-row"
      >
        <div class="w-full min-w-0 flex-1 sm:min-h-44">
          <template v-if="batch.progress">
            <p class="mb-6 text-3xl leading-tight font-bold sm:text-4xl">Lendo os arquivos</p>
            <ImportProgress :progress="batch.progress" />
          </template>
          <template v-else>
            <p class="text-3xl leading-tight font-bold sm:text-4xl">
              Solte aqui a pasta da tabela IBPT
            </p>
            <p class="mt-3 max-w-xl text-white/80">
              Arquivos .csv, .xlsx ou .xls, um por estado. Depois é só informar a nova vigência e
              baixar o arquivo do ERP.
            </p>
            <div class="mt-7 flex flex-wrap gap-3">
              <button class="btn btn-primary" :disabled="batch.busy" @click="folderInput?.click()">
                Escolher pasta
              </button>
              <button
                class="btn border-white/50 bg-black hover:border-white"
                :disabled="batch.busy"
                @click="fileInput?.click()"
              >
                Escolher arquivos
              </button>
            </div>
          </template>
        </div>
        <!-- O Tião aponta para a esquerda, na direção do texto. -->
        <img :src="tiao" alt="Tião, mascote do Solution ERP" width="151" height="156" />
      </div>
      <ImportProgress v-else-if="batch.progress" :progress="batch.progress" class="py-1" />
      <div v-else class="flex flex-wrap items-center justify-between gap-3">
        <p class="text-soft">Solte mais arquivos aqui ou escolha:</p>
        <div class="flex flex-wrap gap-3">
          <button class="btn" :disabled="batch.busy" @click="folderInput?.click()">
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
