<template>
  <div class="page">
    <PageHeader title="花费与账单" desc="消耗汇总、计划预算消耗与每一笔扣费流水" />

    <!-- 汇总 -->
    <div class="grid grid-4">
      <MetricCard label="累计消耗" :value="money(summary.spend)" unit="" :icon="Coin" />
      <MetricCard label="累计展现" :value="int(summary.impressions)" unit="次" :icon="DataLine" />
      <MetricCard label="计划数" :value="String(plans.length)" unit="个" :icon="Tickets" />
      <MetricCard
        label="整体预算使用率"
        :value="budgetUsage.toFixed(1)"
        unit="%"
        :icon="TrendCharts"
        :progress="budgetUsage"
      />
    </div>

    <!-- 计划预算消耗 -->
    <div class="card" style="margin-top: var(--space-4)">
      <div class="card-title">
        <span>计划预算消耗</span>
        <span class="card-hint">预算使用率 = 已消耗 / 日预算</span>
      </div>
      <el-table v-loading="loading" :data="plans" style="width: 100%">
        <el-table-column prop="title" label="计划名称" min-width="220" show-overflow-tooltip>
          <template #default="{ row }">
            <div class="name-cell">
              <span class="plan-name">{{ row.title }}</span>
              <span class="plan-meta">ID {{ row.adId }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="110">
          <template #default="{ row }">
            <StatusTag :status="row.status" />
          </template>
        </el-table-column>
        <el-table-column label="日预算" width="130" align="right">
          <template #default="{ row }">
            <span class="tabular">{{ money(row.dailyBudget) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="已消耗" width="130" align="right">
          <template #default="{ row }">
            <span class="tabular">{{ money(row.spend) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="预算使用率" min-width="200">
          <template #default="{ row }">
            <div class="usage-cell">
              <el-progress
                :percentage="usageOf(row)"
                :stroke-width="6"
                :show-text="false"
                :color="usageColor(usageOf(row))"
              />
              <span class="tabular usage-text">{{ usageOf(row).toFixed(1) }}%</span>
            </div>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无计划预算数据" :image-size="96" />
        </template>
      </el-table>
    </div>

    <!-- 扣费流水 -->
    <div class="card" style="margin-top: var(--space-4)">
      <div class="card-title">
        <span>扣费流水</span>
        <span class="card-hint">最近 {{ flows.length }} 笔</span>
      </div>
      <el-table v-loading="loading" :data="flows" style="width: 100%">
        <el-table-column label="时间" width="200">
          <template #default="{ row }">{{ formatTime(row.tsText) }}</template>
        </el-table-column>
        <el-table-column label="计划 ID" width="130">
          <template #default="{ row }">
            <span class="tabular">{{ row.ad_id ?? '—' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="扣费金额" width="160" align="right">
          <template #default="{ row }">
            <span class="tabular amount">{{ money(row.pay_price) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="记账状态">
          <template #default>
            <el-tag type="success" size="small" effect="light" round>已入账</el-tag>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无扣费记录" :image-size="96" />
        </template>
      </el-table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Coin, DataLine, Tickets, TrendCharts } from '@element-plus/icons-vue'
import PageHeader from '@/components/PageHeader.vue'
import MetricCard from '@/components/MetricCard.vue'
import StatusTag from '@/components/StatusTag.vue'
import { getBilling } from '@/api/report'
import { ApiError } from '@/api/http'
import type { BillingFlow, BillingPlan, OverviewCards } from '@/api/types'

const loading = ref(true)
const summary = ref<OverviewCards>({ spend: 0, impressions: 0 })
const plans = ref<BillingPlan[]>([])
const flows = ref<BillingFlow[]>([])

const budgetUsage = computed(() => {
  const totalBudget = plans.value.reduce((s, p) => s + Number(p.dailyBudget || 0), 0)
  const totalSpend = plans.value.reduce((s, p) => s + Number(p.spend || 0), 0)
  return totalBudget > 0 ? (totalSpend / totalBudget) * 100 : 0
})

function usageOf(row: BillingPlan): number {
  const budget = Number(row.dailyBudget || 0)
  if (budget <= 0) return 0
  return Math.min(100, (Number(row.spend || 0) / budget) * 100)
}

function usageColor(v: number): string {
  if (v >= 80) return 'var(--color-warning)'
  if (v >= 95) return 'var(--color-danger)'
  return 'var(--color-brand)'
}

async function load() {
  loading.value = true
  try {
    const res = await getBilling(50)
    summary.value = res.summary ?? { spend: 0, impressions: 0 }
    plans.value = res.plans ?? []
    flows.value = res.flows ?? []
  } catch (e) {
    ElMessage.error(e instanceof ApiError ? e.message : '账单数据加载失败')
  } finally {
    loading.value = false
  }
}

function money(v: unknown): string {
  const n = Number(v ?? 0)
  return '¥' + (isFinite(n) ? n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00')
}
function int(v: unknown): string {
  const n = Number(v ?? 0)
  return isFinite(n) ? n.toLocaleString('zh-CN') : '0'
}
function formatTime(s?: string): string {
  return s ? s.replace('T', ' ').slice(0, 19) : '—'
}

onMounted(load)
</script>

<style scoped>
.card-hint {
  font-size: var(--font-size-xs);
  color: var(--color-text-3);
  font-weight: var(--font-weight-regular);
}
.name-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.plan-name {
  font-weight: var(--font-weight-medium);
}
.plan-meta {
  font-size: 11px;
  color: var(--color-text-3);
}
.usage-cell {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.usage-cell :deep(.el-progress) {
  flex: 1;
}
.usage-text {
  width: 52px;
  text-align: right;
  font-size: var(--font-size-xs);
  color: var(--color-text-2);
}
.amount {
  font-weight: var(--font-weight-medium);
}
</style>
