<template>
  <div class="page">
    <PageHeader title="数据大盘" desc="账户累计投放表现，按登录账户统计" />

    <!-- ============ 指标卡 ============ -->
    <div class="grid grid-4">
      <MetricCard
        v-for="card in cards"
        :key="card.label"
        :label="card.label"
        :value="card.value"
        :unit="card.unit"
        :icon="card.icon"
        :progress="card.progress"
      />
    </div>

    <!-- ============ 趋势 + Top5 ============ -->
    <div class="grid grid-2-1" style="margin-top: var(--space-4)">
      <div class="card">
        <div class="card-title">
          <span>消耗趋势（24 小时）</span>
          <span class="card-hint">按小时聚合</span>
        </div>
        <el-skeleton v-if="loading" :rows="6" animated />
        <ChartCard v-else-if="trend.length" :option="chartOption" height="300px" />
        <el-empty v-else description="暂无消耗数据" :image-size="88" />
      </div>

      <div class="card">
        <div class="card-title">
          <span>消耗 Top5 计划</span>
          <span class="card-hint">按消耗降序</span>
        </div>
        <el-skeleton v-if="loading" :rows="6" animated />
        <el-table v-else-if="topPlans.length" :data="topPlans" size="default">
          <el-table-column type="index" label="#" width="46" align="center" />
          <el-table-column prop="title" label="计划名称" min-width="130" show-overflow-tooltip />
          <el-table-column label="消耗" width="150">
            <template #default="{ row }">
              <div class="share-cell">
                <span class="tabular">{{ money(row.spend) }}</span>
                <el-progress
                  :percentage="sharePercent(row.spend)"
                  :show-text="false"
                  :stroke-width="4"
                  color="var(--color-brand)"
                />
              </div>
            </template>
          </el-table-column>
        </el-table>
        <el-empty v-else description="暂无计划消耗" :image-size="88" />
      </div>
    </div>

    <!-- ============ 最近扣费流水 ============ -->
    <div class="card" style="margin-top: var(--space-4)">
      <div class="card-title">
        <span>最近扣费流水</span>
        <span class="card-hint">最新 5 笔</span>
      </div>
      <el-skeleton v-if="loading" :rows="4" animated />
      <el-table v-else-if="flows.length" :data="flows" size="default">
        <el-table-column label="时间" width="190">
          <template #default="{ row }">{{ formatTime(row.tsText) }}</template>
        </el-table-column>
        <el-table-column label="计划 ID" width="120">
          <template #default="{ row }">
            <span class="tabular">{{ row.ad_id ?? '—' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="扣费金额" width="150">
          <template #default="{ row }">
            <span class="tabular amount">{{ money(row.pay_price) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="状态">
          <template #default>
            <el-tag type="success" size="small" effect="light" round>已入账</el-tag>
          </template>
        </el-table-column>
      </el-table>
      <el-empty v-else description="暂无扣费记录" :image-size="88" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import {
  Coin,
  DataLine,
  PieChart,
  TrendCharts,
  WarningFilled
} from '@element-plus/icons-vue'
import PageHeader from '@/components/PageHeader.vue'
import MetricCard from '@/components/MetricCard.vue'
import ChartCard from '@/components/ChartCard.vue'
import { getOverview } from '@/api/report'
import { getBilling } from '@/api/report'
import { listAds } from '@/api/campaign'
import { ApiError } from '@/api/http'
import type { BillingFlow, TopPlan, TrendPoint } from '@/api/types'
import type { EChartsOption } from 'echarts'

const loading = ref(true)
const spend = ref(0)
const impressions = ref(0)
const activeCount = ref(0)
const budgetUsage = ref(0)
const trend = ref<TrendPoint[]>([])
const topPlans = ref<TopPlan[]>([])
const flows = ref<BillingFlow[]>([])

const cards = computed(() => [
  { label: '累计消耗', value: money(spend.value), unit: '', icon: Coin },
  { label: '累计展现', value: int(impressions.value), unit: '次', icon: DataLine },
  { label: '投放中计划', value: String(activeCount.value), unit: '个', icon: PieChart },
  {
    label: '预算使用率',
    value: budgetUsage.value.toFixed(1),
    unit: '%',
    icon: TrendCharts,
    progress: budgetUsage.value
  }
])

/**
 * 趋势图数据：固定 24 小时轴。
 * 后端只返回「有数据的小时」，缺的小时在前端补 0 —— 这是可视化补全，
 * 不是造数据：缺失即当小时无消耗。好处是单点数据也能正常画出折线。
 */
const chartData = computed(() => {
  const map = new Map<string, number>()
  for (const t of trend.value) {
    const label = t.statHour.slice(-5)
    map.set(label, (map.get(label) || 0) + Number(t.spend || 0))
  }
  const labels: string[] = []
  const values: number[] = []
  for (let h = 0; h < 24; h++) {
    const label = `${String(h).padStart(2, '0')}:00`
    labels.push(label)
    values.push(map.get(label) ?? 0)
  }
  return { labels, values }
})

const chartOption = computed<EChartsOption>(() => ({
  grid: { left: 8, right: 8, top: 16, bottom: 4, containLabel: true },
  tooltip: {
    trigger: 'axis',
    backgroundColor: '#fff',
    borderColor: '#e5e6eb',
    textStyle: { color: '#1f2329', fontSize: 12 },
    formatter: (params: any) => {
      const p = Array.isArray(params) ? params[0] : params
      return `${p.axisValue}<br/>消耗 ${money(p.value)}`
    }
  },
  xAxis: {
    type: 'category',
    boundaryGap: false,
    data: chartData.value.labels,
    axisLine: { lineStyle: { color: '#e5e6eb' } },
    axisTick: { show: false },
    axisLabel: { color: '#8f959e', fontSize: 11, interval: 3 }
  },
  yAxis: {
    type: 'value',
    splitLine: { lineStyle: { color: '#f0f1f3', type: 'dashed' } },
    axisLabel: { color: '#8f959e', fontSize: 11 }
  },
  series: [
    {
      type: 'line',
      smooth: true,
      showSymbol: false,
      data: chartData.value.values,
      lineStyle: { width: 2, color: '#2563eb' },
      areaStyle: {
        color: {
          type: 'linear',
          x: 0,
          y: 0,
          x2: 0,
          y2: 1,
          colorStops: [
            { offset: 0, color: 'rgba(37, 99, 235, 0.22)' },
            { offset: 1, color: 'rgba(37, 99, 235, 0.01)' }
          ]
        }
      }
    }
  ]
}))

async function load() {
  loading.value = true
  try {
    const [overview, billing, activePage] = await Promise.all([
      getOverview(),
      getBilling(50).catch(() => null),
      listAds({ status: 1, pageNum: 1, pageSize: 1 }).catch(() => null)
    ])

    spend.value = Number(overview.cards?.spend ?? 0)
    impressions.value = Number(overview.cards?.impressions ?? 0)
    trend.value = overview.trend ?? []
    topPlans.value = overview.topPlans ?? []

    activeCount.value = activePage?.total ?? 0

    if (billing) {
      const totalBudget = billing.plans.reduce((s, p) => s + Number(p.dailyBudget || 0), 0)
      const totalSpend = billing.plans.reduce((s, p) => s + Number(p.spend || 0), 0)
      budgetUsage.value = totalBudget > 0 ? (totalSpend / totalBudget) * 100 : 0
      flows.value = (billing.flows ?? []).slice(0, 5)
    }
  } catch (e) {
    ElMessage.error(e instanceof ApiError ? e.message : '数据加载失败')
  } finally {
    loading.value = false
  }
}

function money(v: unknown): string {
  const n = Number(v ?? 0)
  if (!isFinite(n)) return '¥0.00'
  return '¥' + n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function int(v: unknown): string {
  const n = Number(v ?? 0)
  return isFinite(n) ? n.toLocaleString('zh-CN') : '0'
}

/** Top5 占比条：按当前列表中最大消耗归一，视觉上更容易比较 */
function sharePercent(v: unknown): number {
  const max = Math.max(...topPlans.value.map((p) => Number(p.spend || 0)), 1)
  const n = Number(v ?? 0)
  return Math.min(100, Math.round((n / max) * 100))
}

function formatTime(s?: string): string {
  if (!s) return '—'
  return s.replace('T', ' ').slice(0, 19)
}

onMounted(load)
</script>

<style scoped>
.card-hint {
  font-size: var(--font-size-xs);
  color: var(--color-text-3);
  font-weight: var(--font-weight-regular);
}

.share-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.amount {
  color: var(--color-text-1);
  font-weight: var(--font-weight-medium);
}
</style>
