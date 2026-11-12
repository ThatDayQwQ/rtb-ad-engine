<template>
  <div class="metric-card">
    <div class="metric-icon" :style="{ background: tint }">
      <el-icon :size="20" color="var(--color-brand)">
        <component :is="icon" />
      </el-icon>
    </div>
    <div class="metric-body">
      <div class="metric-label">{{ label }}</div>
      <div class="metric-value">
        <span class="tabular">{{ value }}</span>
        <span v-if="unit" class="metric-unit">{{ unit }}</span>
      </div>
      <div v-if="progress !== undefined" class="metric-progress">
        <el-progress
          :percentage="Math.min(progress, 100)"
          :show-text="false"
          :stroke-width="4"
          :color="progressColor"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, type Component } from 'vue'

const props = defineProps<{
  label: string
  value: string
  unit?: string
  icon: Component
  /** 0~100，传了才显示底部进度条 */
  progress?: number
}>()

/** 图标底色：品牌蓝 8% 透明度 */
const tint = 'var(--color-brand-soft)'

const progressColor = computed(() =>
  (props.progress ?? 0) >= 80 ? 'var(--color-warning)' : 'var(--color-brand)'
)
</script>

<style scoped>
.metric-card {
  display: flex;
  align-items: flex-start;
  gap: var(--space-3);
  background: var(--color-bg-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--space-5);
  min-height: 92px;
}

.metric-icon {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
}

.metric-body {
  min-width: 0;
  flex: 1;
}

.metric-label {
  font-size: var(--font-size-xs);
  color: var(--color-text-3);
  line-height: 1.4;
  margin-bottom: 2px;
  white-space: nowrap;
}

.metric-value {
  display: flex;
  align-items: baseline;
  gap: 4px;
  font-size: var(--font-size-display);
  font-weight: var(--font-weight-bold);
  color: var(--color-text-1);
  line-height: 1.2;
  white-space: nowrap;
}

.metric-unit {
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-regular);
  color: var(--color-text-3);
}

.metric-progress {
  margin-top: 10px;
  width: 100%;
}
</style>
