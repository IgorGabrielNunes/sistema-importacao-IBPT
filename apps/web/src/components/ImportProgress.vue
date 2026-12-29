<script setup lang="ts">
import { computed } from 'vue'
import { number } from '../lib/format'
import type { Progress } from '../worker/client'

const props = defineProps<{ progress: Progress }>()
const percent = computed(() => Math.round((props.progress.done / props.progress.total) * 100))
</script>

<template>
  <div role="status">
    <div class="flex justify-between gap-4">
      <span class="truncate">{{ progress.name }}</span>
      <span class="num shrink-0">{{ number(progress.done) }} de {{ number(progress.total) }}</span>
    </div>
    <div class="mt-2 h-2 overflow-hidden rounded-full bg-soft/40">
      <div class="h-full bg-brand transition-[width]" :style="{ width: `${percent}%` }" />
    </div>
  </div>
</template>
