<script setup lang="ts" generic="T">
import { useVirtualizer } from '@tanstack/vue-virtual'
import { computed, shallowReactive, shallowRef, useTemplateRef, watch } from 'vue'

const PAGE = 100

const props = defineProps<{
  label: string
  /** Larguras das colunas, no formato de `grid-template-columns`. */
  template: string
  minWidth: number
  rowHeight: number
  /** Busca uma página. Uma função nova significa consulta nova, e a tabela recarrega. */
  load: (offset: number, limit: number) => Promise<{ total: number; items: T[] }>
  empty: string
}>()

const viewport = useTemplateRef<HTMLElement>('viewport')
const total = shallowRef<number | null>(null)
let pages = shallowReactive(new Map<number, T[]>())
const current = shallowRef(pages)
let requested = new Set<number>()

const virtualizer = useVirtualizer(
  computed(() => ({
    count: total.value ?? 0,
    getScrollElement: () => viewport.value,
    estimateSize: () => props.rowHeight,
    overscan: 12,
  })),
)
const visible = computed(() => virtualizer.value.getVirtualItems())

async function fetchPage(page: number) {
  if (requested.has(page)) return
  requested.add(page)
  const target = pages
  const { load } = props
  const result = await load(page * PAGE, PAGE)
  // Uma resposta de consulta antiga não pode aparecer na nova.
  if (load !== props.load) return
  target.set(page, result.items)
  total.value = result.total
  current.value = target
}

watch(
  () => props.load,
  () => {
    pages = shallowReactive(new Map())
    requested = new Set()
    // Mantém a posição: após alterar os dados, o usuário continua vendo as mesmas linhas.
    const first = Math.floor((visible.value[0]?.index ?? 0) / PAGE)
    void fetchPage(first)
    if (first > 0) void fetchPage(0)
  },
  { immediate: true },
)

watch(visible, (items) => {
  for (const page of new Set(items.map((item) => Math.floor(item.index / PAGE)))) {
    void fetchPage(page)
  }
})

const itemAt = (index: number) => current.value.get(Math.floor(index / PAGE))?.[index % PAGE]

defineExpose({ total })
</script>

<template>
  <div
    ref="viewport"
    role="table"
    tabindex="0"
    :aria-label="label"
    :aria-rowcount="total ?? -1"
    class="h-[460px] overflow-auto rounded-md border border-line text-sm"
  >
    <div :style="{ minWidth: `${minWidth}px` }">
      <div
        role="row"
        class="sticky top-0 z-10 grid items-center bg-panel font-semibold *:truncate *:px-3 *:py-2"
        :style="{ gridTemplateColumns: template }"
      >
        <slot name="head" />
      </div>
      <div v-if="total === 0" class="sticky left-0 px-3 py-10 text-center text-soft">
        <slot name="empty" />
        <p>{{ empty }}</p>
      </div>
      <div class="relative" :style="{ height: `${virtualizer.getTotalSize()}px` }">
        <div
          v-for="row in visible"
          :key="row.index"
          role="row"
          class="absolute inset-x-0 top-0 grid items-center border-t border-line *:truncate *:px-3"
          :style="{
            gridTemplateColumns: template,
            height: `${rowHeight}px`,
            transform: `translateY(${row.start}px)`,
          }"
        >
          <slot v-if="itemAt(row.index) !== undefined" name="row" :item="itemAt(row.index)!" />
        </div>
      </div>
    </div>
  </div>
</template>
