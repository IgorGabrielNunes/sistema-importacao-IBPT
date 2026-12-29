<script setup lang="ts">
import { FIELD_DEFS, FIELDS, type Field, type FileSummary, type Mapping } from '@ibpt/core'
import { computed, onMounted, reactive, useTemplateRef } from 'vue'
import { useBatch } from '../stores/batch'

const props = defineProps<{ file: FileSummary }>()
const emit = defineEmits<{ close: [] }>()
const batch = useBatch()
const dialog = useTemplateRef('dialog')

const header = props.file.mapping!.header
const choice = reactive(
  Object.fromEntries(FIELDS.map((f) => [f, props.file.mapping!.current[f] ?? ''])),
) as Record<Field, number | ''>

const isRequired = (field: Field) => FIELD_DEFS[field].required && field !== 'uf'
const missing = computed(() => FIELDS.some((f) => isRequired(f) && choice[f] === ''))

onMounted(() => dialog.value?.showModal())

async function save() {
  const mapping: Mapping = {}
  for (const field of FIELDS) {
    const index = choice[field]
    if (index !== '') mapping[field] = index
  }
  if (await batch.setMapping(props.file.id, mapping)) emit('close')
}
</script>

<template>
  <dialog
    ref="dialog"
    class="m-auto w-[min(640px,calc(100vw-32px))] rounded-lg p-6 backdrop:bg-ink/50"
    aria-labelledby="titulo-mapeamento"
    @close="emit('close')"
  >
    <h3 id="titulo-mapeamento" class="text-lg font-bold">Associar colunas</h3>
    <p class="mt-1 text-soft">
      Indique qual coluna de {{ file.name }} corresponde a cada campo. A escolha vale para todos os
      arquivos com o mesmo cabeçalho.
    </p>
    <form @submit.prevent="save">
      <div class="mt-5 grid gap-x-5 gap-y-3 sm:grid-cols-2">
        <label v-for="field in FIELDS" :key="field">
          <span class="label">
            {{ FIELD_DEFS[field].label }}
            <span v-if="isRequired(field)" class="font-normal text-soft">(obrigatório)</span>
          </span>
          <select
            v-model="choice[field]"
            class="field"
            :class="isRequired(field) && choice[field] === '' && 'border-erro'"
          >
            <option value="">
              {{ field === 'uf' ? 'Usar o nome do arquivo' : 'Não existe no arquivo' }}
            </option>
            <option v-for="(name, index) in header" :key="index" :value="index">
              {{ name || `Coluna ${index + 1}` }}
            </option>
          </select>
        </label>
      </div>
      <p v-if="batch.error" role="alert" class="mt-4 text-erro">{{ batch.error }}</p>
      <div class="mt-6 flex justify-end gap-3">
        <button type="button" class="btn" @click="dialog?.close()">Cancelar</button>
        <button class="btn btn-primary" :disabled="missing || batch.busy">Associar</button>
      </div>
    </form>
  </dialog>
</template>
