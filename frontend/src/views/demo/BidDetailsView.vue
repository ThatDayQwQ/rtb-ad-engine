<template>
  <div class="page">
    <DemoBanner title="竞价明细" subtitle="全部账户的竞价原始日志，用于排查单次竞价结果" />
    <PageHeader title="竞价明细" desc="每次竞价请求的完整记录：人群、候选数、胜出计划与扣费" />

    <div class="card">
      <!-- 筛选 -->
      <div class="filter-bar">
        <el-date-picker
          v-model="range"
          type="datetimerange"
          range-separator="至"
          start-placeholder="开始时间"
          end-placeholder="结束时间"
          value-format="YYYY-MM-DD HH:mm:ss"
          style="width: 380px"
        />
        <el-input v-model="slotCode" placeholder="广告位" clearable style="width: 160px" />
        <el-input v-model="adId" placeholder="广告 ID" clearable style="width: 140px" />
        <el-select v-model="result" style="width: 140px">
          <el-option label="全部结果" :value="-1" />
          <el-option label="有广告" :value="1" />
          <el-option label="空广告" :value="0" />
        </el-select>
        <el-button type="primary" :icon="Search" @click="onSearch">查询</el-button>
        <el-button :icon="Refresh" @click="onReset">重置</el-button>
      </div>

      <!-- 表格 -->
      <el-table v-loading="loading" :data="rows" style="width: 100%" table-layout="fixed">
        <el-table-column label="竞价时间" width="160">
          <template #default="{ row }">{{ formatTime(row.bid_at) }}</template>
        </el-table-column>

        <el-table-column label="请求 ID" width="120">
          <template #default="{ row }">
            <el-tooltip :content="row.request_id" placement="top">
              <span class="mono">{{ short(row.request_id) }}</span>
            </el-tooltip>
          </template>
        </el-table-column>

        <el-table-column prop="slot_code" label="广告位" width="125" show-overflow-tooltip />

        <el-table-column label="人群" width="175">
          <template #default="{ row }">
            <span class="muted">
              {{ regionName(row.region) }} · {{ row.age }}岁 · {{ row.gender === 2 ? '女' : row.gender === 1 ? '男' : '未知' }}
            </span>
          </template>
        </el-table-column>

        <el-table-column label="候选/命中" width="105" align="center">
          <template #default="{ row }">
            <span class="tabular">{{ row.candidate_cnt }} / {{ row.match_cnt }}</span>
          </template>
        </el-table-column>

        <el-table-column label="结果" width="100">
          <template #default="{ row }">
            <el-tag v-if="row.has_ad === 1" type="success" size="small" effect="light" round>有广告</el-tag>
            <el-tag v-else type="info" size="small" effect="light" round>空广告</el-tag>
          </template>
        </el-table-column>

        <el-table-column label="胜出计划" width="125">
          <template #default="{ row }">
            <span v-if="row.ad_id" class="tabular">{{ row.ad_id }}</span>
            <span v-else class="muted">兜底 · 未扣费</span>
          </template>
        </el-table-column>

        <el-table-column label="扣费" width="115" align="right">
          <template #default="{ row }">
            <span v-if="row.pay_price !== null" class="tabular amount">{{ money(row.pay_price) }}</span>
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>

        <el-table-column label="耗时" width="90" align="right">
          <template #default="{ row }">
            <span class="tabular muted">{{ row.cost_ms }} ms</span>
          </template>
        </el-table-column>

        <template #empty>
          <el-empty description="暂无竞价记录" :image-size="96" />
        </template>
      </el-table>

      <!-- 游标翻页：只有上一页 / 下一页 -->
      <div class="pager">
        <el-button :disabled="cursorStack.length === 0 || loading" :icon="ArrowLeft" @click="prevPage">
          上一页
        </el-button>
        <span class="pager-info">第 {{ pageNo }} 页 · 本页 {{ rows.length }} 条</span>
        <el-button :disabled="!nextCursor || loading" @click="nextPage">
          下一页<el-icon class="el-icon--right"><ArrowRight /></el-icon>
        </el-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { ArrowLeft, ArrowRight, Refresh, Search } from '@element-plus/icons-vue'
import PageHeader from '@/components/PageHeader.vue'
import DemoBanner from '@/components/DemoBanner.vue'
import { getBidDetails } from '@/api/report'
import { ApiError } from '@/api/http'
import type { BidDetailRow, BidDetailsCursor } from '@/api/types'

const loading = ref(false)
const rows = ref<BidDetailRow[]>([])
const nextCursor = ref<BidDetailsCursor | null>(null)
/** 游标栈：记录每一页的起点游标，用于「上一页」 */
const cursorStack = ref<(BidDetailsCursor | null)[]>([])
const pageNo = ref(1)

const range = ref<[string, string] | null>(null)
const slotCode = ref('')
const adId = ref('')
const result = ref<number>(-1)

const REGION_NAMES: Record<string, string> = {
  '110000': '北京',
  '310000': '上海',
  '440100': '广州',
  '510100': '成都',
  '330100': '杭州'
}

function currentCursor(): BidDetailsCursor | null {
  return cursorStack.value.length ? cursorStack.value[cursorStack.value.length - 1] : null
}

async function load(cursor: BidDetailsCursor | null) {
  loading.value = true
  try {
    const res = await getBidDetails({
      startAt: range.value?.[0],
      endAt: range.value?.[1],
      slotCode: slotCode.value.trim() || undefined,
      adId: adId.value.trim() ? Number(adId.value.trim()) : undefined,
      result: result.value === -1 ? undefined : result.value,
      cursorBidAt: cursor?.bidAt,
      cursorId: cursor?.id,
      pageSize: 20
    })
    rows.value = res.list ?? []
    nextCursor.value = res.nextCursor ?? null
  } catch (e) {
    ElMessage.error(e instanceof ApiError ? e.message : '明细加载失败')
  } finally {
    loading.value = false
  }
}

function onSearch() {
  cursorStack.value = []
  pageNo.value = 1
  load(null)
}

function onReset() {
  range.value = null
  slotCode.value = ''
  adId.value = ''
  result.value = -1
  onSearch()
}

function nextPage() {
  if (!nextCursor.value) return
  cursorStack.value.push(nextCursor.value)
  pageNo.value += 1
  load(nextCursor.value)
}

function prevPage() {
  if (!cursorStack.value.length) return
  cursorStack.value.pop()
  pageNo.value = Math.max(1, pageNo.value - 1)
  load(currentCursor())
}

function short(s: string): string {
  return s ? s.slice(0, 10) + '…' : '—'
}
function regionName(code: string): string {
  return REGION_NAMES[code] || code
}
function formatTime(s?: string): string {
  return s ? s.replace('T', ' ').slice(0, 19) : '—'
}
function money(v: unknown): string {
  const n = Number(v ?? 0)
  return '¥' + (isFinite(n) ? n.toFixed(4) : '0.0000')
}

onMounted(() => load(null))
</script>

<style scoped>
.filter-bar {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-bottom: var(--space-4);
  flex-wrap: wrap;
}
.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  color: var(--color-text-2);
}
.muted {
  color: var(--color-text-3);
  font-size: 12px;
}
.amount {
  font-weight: var(--font-weight-medium);
}
.pager {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-3);
  margin-top: var(--space-4);
}
.pager-info {
  font-size: var(--font-size-xs);
  color: var(--color-text-3);
}
</style>
