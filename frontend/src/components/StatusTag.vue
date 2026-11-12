<template>
  <el-tag :type="tagType" :effect="effect" size="small" round class="status-tag">
    <span class="dot" :style="{ background: dotColor }"></span>
    {{ label }}
  </el-tag>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ status: number | string }>()

const MAP: Record<string, { label: string; type: 'success' | 'info' | 'warning' }> = {
  '1': { label: '投放中', type: 'success' },
  '2': { label: '已暂停', type: 'info' },
  '3': { label: '预算用尽', type: 'warning' }
}

const current = computed(() => MAP[String(props.status)] ?? { label: '未知', type: 'info' as const })
const label = computed(() => current.value.label)
const tagType = computed(() => current.value.type)
const effect = 'light' as const

const dotColor = computed(() => {
  switch (current.value.type) {
    case 'success':
      return 'var(--color-success)'
    case 'warning':
      return 'var(--color-warning)'
    default:
      return 'var(--color-text-3)'
  }
})
</script>

<style scoped>
.status-tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: none;
  font-size: var(--font-size-xs);
}
.dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  display: inline-block;
}
</style>
