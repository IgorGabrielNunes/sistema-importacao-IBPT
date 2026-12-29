<script setup lang="ts">
import {
  columnLabel,
  type ColumnId,
  type CurrentValueFilter,
  type RuleInput,
  type RulePreview,
} from '@ibpt/core'
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import { cell, isDateColumn, number, plural } from '../lib/format'
import { useBatch } from '../stores/batch'
import { call } from '../worker/client'
import DateInput from './DateInput.vue'

const TIPOS = [
  { id: '0', label: 'NCM' },
  { id: '1', label: 'NBS' },
  { id: '2', label: 'LC 116' },
]

const batch = useBatch()
const mode = ref<'vigencia' | 'avancado'>('vigencia')
const form = reactive({
  column: 'vigenciaFim' as ColumnId,
  value: '',
  scope: 'todas' as 'todas' | 'algumas',
  ufs: [] as string[],
  tipos: [] as string[],
  op: '' as CurrentValueFilter['op'] | '',
  currentValue: '',
})

const column = computed(() => (mode.value === 'vigencia' ? 'vigenciaFim' : form.column))
const isDate = computed(() => isDateColumn(column.value))
/** Uma data ainda sendo digitada não é um erro. */
const isPartial = (value: string) => isDate.value && value.length < 10
const preview = shallowRef<RulePreview | null>(null)
const previewError = ref('')

watch(column, () => {
  form.value = ''
  form.currentValue = ''
  if (!isDateColumn(column.value) && (form.op === 'anterior' || form.op === 'posterior'))
    form.op = ''
})

/** `null` enquanto o formulário está incompleto. */
const rule = computed<RuleInput | null>(() => {
  const advanced = mode.value === 'avancado'
  if (isPartial(form.value)) return null
  if (form.scope === 'algumas' && form.ufs.length === 0) return null
  const input: RuleInput = { column: column.value, value: form.value }
  if (form.scope === 'algumas') input.ufs = [...form.ufs].sort()
  if (advanced && form.tipos.length > 0) input.tipos = [...form.tipos].sort()
  if (advanced && form.op === 'vazio') input.current = { op: 'vazio' }
  else if (advanced && form.op !== '') {
    if (form.currentValue === '' || isPartial(form.currentValue)) return null
    input.current = { op: form.op, value: form.currentValue }
  }
  return input
})

watch([rule, () => batch.version], async ([input]) => {
  previewError.value = ''
  if (!input) return void (preview.value = null)
  try {
    const result = await call('previewRule', input)
    if (input === rule.value) preview.value = result
  } catch (error) {
    if (input !== rule.value) return
    preview.value = null
    // Um campo ainda em branco não é erro de quem está preenchendo.
    if (input.value !== '') previewError.value = (error as Error).message
  }
})

async function apply() {
  if (!rule.value || !(await batch.addRule(rule.value))) return
  form.value = ''
  form.currentValue = ''
}
</script>

<template>
  <section aria-labelledby="titulo-alterar">
    <h2 id="titulo-alterar" class="mb-3 text-lg font-bold">Alterar</h2>
    <form class="rounded-lg bg-panel p-5" @submit.prevent="apply">
      <h3 class="text-xl font-bold">
        {{ mode === 'vigencia' ? 'Alterar vigência final' : 'Alterar qualquer coluna' }}
      </h3>

      <label v-if="mode === 'avancado'" class="mt-4 block">
        <span class="label">Coluna</span>
        <select v-model="form.column" class="field">
          <option v-for="id in batch.summary!.columns" :key="id" :value="id">
            {{ columnLabel(id) }}
          </option>
        </select>
      </label>

      <label class="mt-4 block">
        <span class="label">{{ mode === 'vigencia' ? 'Nova vigência final' : 'Novo valor' }}</span>
        <DateInput v-if="isDate" v-model="form.value" class="text-lg" data-testid="novo-valor" />
        <input v-else v-model="form.value" class="field text-lg" data-testid="novo-valor" />
      </label>

      <fieldset class="mt-4">
        <legend class="label">Aplicar em</legend>
        <div class="flex flex-wrap gap-x-5">
          <label class="flex min-h-9 cursor-pointer items-center gap-2">
            <input
              v-model="form.scope"
              type="radio"
              value="todas"
              class="size-4 accent-brand-ink"
            />
            Todas as UFs
          </label>
          <label class="flex min-h-9 cursor-pointer items-center gap-2">
            <input
              v-model="form.scope"
              type="radio"
              value="algumas"
              class="size-4 accent-brand-ink"
            />
            UFs selecionadas
          </label>
        </div>
        <div v-if="form.scope === 'algumas'" class="mt-1 grid grid-cols-7 gap-1.5">
          <label
            v-for="uf in batch.summary!.ufs"
            :key="uf"
            class="cursor-pointer rounded border border-line bg-white py-1.5 text-center text-sm hover:border-ink has-checked:border-ink has-checked:bg-ink has-checked:font-semibold has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-ink"
          >
            <input v-model="form.ufs" type="checkbox" :value="uf" class="sr-only" />{{ uf }}
          </label>
        </div>
      </fieldset>

      <template v-if="mode === 'avancado'">
        <fieldset class="mt-3">
          <legend class="label">
            Só os tipos <span class="font-normal text-soft">(opcional)</span>
          </legend>
          <div class="flex flex-wrap gap-x-5">
            <label
              v-for="tipo in TIPOS"
              :key="tipo.id"
              class="flex min-h-9 cursor-pointer items-center gap-2"
            >
              <input
                v-model="form.tipos"
                type="checkbox"
                :value="tipo.id"
                class="size-4 accent-brand-ink"
              />
              {{ tipo.label }}
            </label>
          </div>
        </fieldset>
        <div class="mt-3 grid grid-cols-2 gap-3">
          <label>
            <span class="label">Valor atual</span>
            <select v-model="form.op" class="field">
              <option value="">Qualquer</option>
              <option value="igual">Igual a</option>
              <option value="vazio">Vazio</option>
              <template v-if="isDateColumn(column)">
                <option value="anterior">Anterior a</option>
                <option value="posterior">Posterior a</option>
              </template>
            </select>
          </label>
          <label v-if="form.op && form.op !== 'vazio'">
            <span class="label">Comparar com</span>
            <DateInput v-if="isDate" v-model="form.currentValue" />
            <input v-else v-model="form.currentValue" class="field" />
          </label>
        </div>
      </template>

      <p v-if="previewError" role="alert" class="mt-4 text-erro">{{ previewError }}</p>
      <div v-if="preview" class="mt-5" data-testid="previa">
        <p class="num">
          <strong>{{ plural(preview.changed, 'linha', 'linhas') }}</strong> em
          {{ plural(preview.files, 'arquivo', 'arquivos') }}
          <template v-if="preview.changed > 0">vão mudar.</template>
          <template v-else>: nada a mudar com este valor e estes filtros.</template>
        </p>
        <div
          v-if="preview.sample.length"
          class="mt-2 max-h-44 overflow-auto rounded border border-line bg-white"
        >
          <table class="num w-full text-left text-sm">
            <thead class="sticky top-0 bg-white">
              <tr class="*:px-2.5 *:py-1.5 *:font-semibold">
                <th>UF</th>
                <th>Código</th>
                <th>Antes</th>
                <th>Depois</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="item in preview.sample"
                :key="item.fileName + item.line"
                class="border-t border-line *:px-2.5 *:py-1.5"
                :title="`${item.fileName}, linha ${item.line}`"
              >
                <td>{{ item.uf }}</td>
                <td>{{ item.codigo }}</td>
                <td class="text-soft">{{ cell(column, item.before) || '(vazio)' }}</td>
                <td>
                  <span class="bg-mark px-1 font-medium">{{
                    cell(column, item.after) || '(vazio)'
                  }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <button class="btn btn-primary mt-5 w-full" :disabled="!preview?.changed || batch.busy">
        {{ preview?.changed ? `Aplicar em ${number(preview.changed)} linhas` : 'Aplicar' }}
      </button>
      <button
        type="button"
        class="link mt-4 text-sm"
        @click="mode = mode === 'vigencia' ? 'avancado' : 'vigencia'"
      >
        {{
          mode === 'vigencia'
            ? 'Alterar outra coluna ou usar filtros'
            : 'Voltar para vigência final'
        }}
      </button>
    </form>

    <div v-if="batch.summary!.rules.length" class="mt-5">
      <div class="mb-1 flex items-baseline justify-between">
        <h3 class="font-semibold">Alterações aplicadas, em ordem</h3>
        <button class="link text-sm" :disabled="batch.busy" @click="batch.undo()">
          Desfazer última
        </button>
      </div>
      <ol class="divide-y divide-line">
        <li
          v-for="(item, index) in batch.summary!.rules"
          :key="item.id"
          class="flex gap-3 py-2.5 text-sm"
          data-testid="regra"
        >
          <span class="num text-soft">{{ index + 1 }}</span>
          <div class="min-w-0 flex-1">
            <p class="break-words">{{ item.description }}</p>
            <p class="num text-soft">
              {{ plural(item.effect.changed, 'linha alterada', 'linhas alteradas') }} em
              {{ plural(item.effect.files, 'arquivo', 'arquivos') }}
            </p>
          </div>
          <button
            class="cursor-pointer self-start text-soft hover:text-erro"
            :disabled="batch.busy"
            :aria-label="`Remover alteração ${index + 1}`"
            @click="batch.removeRule(item.id)"
          >
            Remover
          </button>
        </li>
      </ol>
    </div>
  </section>
</template>
