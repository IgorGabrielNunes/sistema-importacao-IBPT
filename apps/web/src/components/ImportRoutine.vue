<script setup lang="ts">
import type { ListInfo } from '@ibpt/core'
import { computed } from 'vue'
import { date, dayBefore } from '../lib/format'
import { useBatch } from '../stores/batch'

const batch = useBatch()

/** Listas distintas do lote, já com as alterações. O normal é haver só uma. */
const lists = computed(() => {
  const found = new Map<string, ListInfo>()
  for (const list of batch.exportable.flatMap((file) => file.lists)) {
    found.set([list.versao, list.chave, list.start, list.end].join('|'), list)
  }
  return [...found.values()]
})

const ymdtod = (iso: string) => `ymdtod(${iso.split('-').map(Number).join(', ')})`
const callText = (list: ListInfo) =>
  `erpArquivoSqlIBPTImportar_novo.Call(!'${list.versao}', !'${list.chave}', ` +
  `${ymdtod(list.start)}, ${ymdtod(list.end)})`
</script>

<template>
  <section aria-labelledby="titulo-rotina" class="border-t border-line pt-4">
    <h3 id="titulo-rotina" class="font-semibold">Rotina de inicialização</h3>
    <p v-if="lists.length > 1" class="mt-2 text-erro">
      Há {{ lists.length }} combinações de chave e vigência no lote, e a rotina recebe só uma.
      Confira as alterações aplicadas.
    </p>
    <template v-else-if="lists[0]">
      <dl class="num mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
        <dt class="text-soft">Versão</dt>
        <dd>{{ lists[0].versao }}</dd>
        <dt class="text-soft">Chave</dt>
        <dd>{{ lists[0].chave }}</dd>
        <dt class="text-soft">Vigência</dt>
        <dd>{{ date(lists[0].start) }} a {{ date(lists[0].end) }}</dd>
      </dl>
      <code
        class="mt-3 block rounded-md bg-panel p-3 text-[13px] break-words select-all"
        data-testid="chamada"
        >{{ callText(lists[0]) }}</code
      >
      <p class="mt-2 text-sm text-soft">
        No ERP, a lista vigente anterior precisa terminar em {{ date(dayBefore(lists[0].start)) }}.
      </p>
    </template>
  </section>
</template>
