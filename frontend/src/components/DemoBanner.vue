<template>
  <div class="demo-banner">
    <span class="badge">演示模式</span>
    <span class="text">{{ title }}</span>
    <span v-if="subtitle" class="sub">{{ subtitle }}</span>
  </div>
</template>

<script setup lang="ts">
defineProps<{ title: string; subtitle?: string }>()
</script>

<style scoped>
.demo-banner {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: 10px var(--space-4);
  margin-bottom: var(--space-4);
  border-radius: var(--radius-lg);
  background: #1d2129;
  color: #fff;
}

.badge {
  flex: none;
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  background: var(--color-brand);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
  letter-spacing: 0.5px;
}

.text {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.sub {
  font-size: var(--font-size-xs);
  color: rgba(255, 255, 255, 0.55);
}
</style>
