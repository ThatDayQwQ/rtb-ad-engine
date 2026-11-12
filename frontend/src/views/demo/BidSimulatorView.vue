<template>
  <div class="page">
    <DemoBanner title="竞价模拟台" subtitle="手动构造一次竞价请求，观察实时竞价与二价结算" />
    <PageHeader title="竞价模拟台" desc="调用真实竞价接口 POST /bid，返回即线上结果" />

    <div class="sim-layout">
      <!-- ============ 左：请求构造 ============ -->
      <div class="card sim-form">
        <div class="card-title">请求参数</div>

        <div class="presets">
          <button
            v-for="p in PRESETS"
            :key="p.name"
            type="button"
            class="preset"
            :class="{ 'preset--active': activePreset === p.name }"
            @click="applyPreset(p)"
          >
            {{ p.name }}
          </button>
        </div>

        <el-form :model="form" label-position="top" size="default" class="mt16">
          <el-form-item label="广告位">
            <el-select v-model="form.slotCode" style="width: 100%">
              <el-option label="新闻信息流顶部" value="news_feed_top" />
              <el-option label="视频前贴片" value="video_preroll" />
              <el-option label="开屏" value="splash" />
            </el-select>
          </el-form-item>

          <el-form-item label="地域">
            <el-select v-model="form.region" style="width: 100%">
              <el-option v-for="r in REGIONS" :key="r.value" :label="r.label" :value="r.value" />
            </el-select>
          </el-form-item>

          <el-form-item label="年龄段">
            <el-select v-model="form.ageBucket" style="width: 100%">
              <el-option v-for="a in AGE_BUCKETS" :key="a" :label="a" :value="a" />
            </el-select>
          </el-form-item>

          <el-form-item label="性别">
            <el-radio-group v-model="form.gender">
              <el-radio-button :value="1">男</el-radio-button>
              <el-radio-button :value="2">女</el-radio-button>
            </el-radio-group>
          </el-form-item>

          <el-form-item label="行业类目（可选）">
            <el-select v-model="form.categoryCode" clearable placeholder="不限" style="width: 100%">
              <el-option v-for="c in CATEGORIES" :key="c.value" :label="c.label" :value="c.value" />
            </el-select>
          </el-form-item>

          <el-button
            type="primary"
            size="large"
            style="width: 100%; margin-top: 8px"
            :loading="loading"
            @click="run"
          >
            发起竞价
          </el-button>
          <p class="hint">该接口免登录，请求会真实走一遍检索 → 扣减 → 二价结算</p>
        </el-form>
      </div>

      <!-- ============ 右：响应 ============ -->
      <div class="card sim-result">
        <div class="card-title">
          <span>竞价结果</span>
          <span v-if="result" class="card-hint">
            {{ result.requestId?.slice(0, 12) }} · {{ result.cost?.total ?? 0 }} ms
          </span>
        </div>

        <el-empty v-if="!result && !loading" description="构造请求后查看竞价结果" :image-size="96" />
        <el-skeleton v-else-if="loading" :rows="6" animated />

        <template v-else-if="result">
          <!-- 兜底 -->
          <div v-if="result.fallback" class="settle settle--fallback">
            <div class="settle-tag">兜底广告</div>
            <div class="settle-title">无符合定向的可用计划</div>
            <p class="settle-desc">系统返回保底广告，本次<strong>不扣费</strong>，主链路不空返。</p>
            <div class="settle-metrics">
              <div><span>候选</span><b class="tabular">{{ result.candidateCnt }}</b></div>
              <div><span>命中</span><b class="tabular">{{ result.matchCnt }}</b></div>
              <div><span>计费</span><b>未计费</b></div>
            </div>
          </div>

          <!-- 胜出 -->
          <template v-else>
            <div class="settle">
              <div class="settle-tag settle-tag--win">胜出计划</div>
              <div class="settle-title">{{ result.winner?.title || ('计划 #' + result.winner?.adId) }}</div>
              <div class="settle-sub">
                广告主 #{{ result.winner?.advertiserId }} · 类目 {{ result.winner?.categoryCode || '—' }}
              </div>

              <div class="settle-price">
                <div class="price-label">实际扣费</div>
                <div class="price-value tabular">{{ money(result.payPrice) }}</div>
                <div class="price-formula">
                  = min(自身出价 {{ money(result.winner?.bid) }}, 次名出价 + ¥0.01)
                </div>
              </div>

              <div class="settle-metrics">
                <div><span>候选</span><b class="tabular">{{ result.candidateCnt }}</b></div>
                <div><span>命中</span><b class="tabular">{{ result.matchCnt }}</b></div>
                <div><span>计费</span><b>{{ result.priceMode === 1 ? '二价' : '一价' }}</b></div>
              </div>
            </div>

            <div class="cand-title">候选列表（按出价降序）</div>
            <el-table :data="result.topCandidates || []" size="small" style="width: 100%">
              <el-table-column label="#" width="46" align="center">
                <template #default="{ $index }">{{ $index + 1 }}</template>
              </el-table-column>
              <el-table-column label="计划" min-width="150" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ row.title || ('计划 #' + row.adId) }}
                </template>
              </el-table-column>
              <el-table-column label="广告主" width="90">
                <template #default="{ row }">
                  <span class="tabular muted">#{{ row.advertiserId }}</span>
                </template>
              </el-table-column>
              <el-table-column label="出价" width="110" align="right">
                <template #default="{ row }">
                  <span class="tabular">{{ money(row.bid) }}</span>
                </template>
              </el-table-column>
              <el-table-column label="结果" width="80" align="center">
                <template #default="{ row }">
                  <el-tag v-if="row.adId === result?.winner?.adId" type="success" size="small" effect="light" round>
                    胜出
                  </el-tag>
                  <span v-else class="muted">—</span>
                </template>
              </el-table-column>
            </el-table>
          </template>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import PageHeader from '@/components/PageHeader.vue'
import DemoBanner from '@/components/DemoBanner.vue'
import { submitBid } from '@/api/ops'
import { ApiError } from '@/api/http'
import type { BidResult } from '@/api/types'

const REGIONS = [
  { value: '110000', label: '北京' },
  { value: '310000', label: '上海' },
  { value: '440100', label: '广州' },
  { value: '510100', label: '成都' },
  { value: '330100', label: '杭州' }
]
const AGE_BUCKETS = ['18-24', '25-30', '31-35', '36-40', '41-45', '46-50', '51+']
const CATEGORIES = [
  { value: 'edu', label: '教育' },
  { value: 'ecom', label: '电商' },
  { value: 'game', label: '游戏' },
  { value: 'finance', label: '金融' },
  { value: 'travel', label: '旅游' },
  { value: 'auto', label: '汽车' },
  { value: 'health', label: '健康' },
  { value: 'news', label: '资讯' }
]

interface Preset {
  name: string
  slotCode: string
  region: string
  ageBucket: string
  gender: number
  categoryCode: string
}

const PRESETS: Preset[] = [
  { name: '北京 · 25-30 · 女', slotCode: 'news_feed_top', region: '110000', ageBucket: '25-30', gender: 2, categoryCode: '' },
  { name: '上海 · 18-24 · 女 · 电商', slotCode: 'news_feed_top', region: '310000', ageBucket: '18-24', gender: 2, categoryCode: 'ecom' },
  { name: '北京 · 31-35 · 男 · 教育', slotCode: 'video_preroll', region: '110000', ageBucket: '31-35', gender: 1, categoryCode: 'edu' },
  { name: '广州 · 46-50 · 男', slotCode: 'splash', region: '440100', ageBucket: '46-50', gender: 1, categoryCode: '' }
]

const form = reactive({
  slotCode: 'news_feed_top',
  region: '110000',
  ageBucket: '25-30',
  gender: 2,
  categoryCode: ''
})

const loading = ref(false)
const result = ref<BidResult | null>(null)
const activePreset = ref('')

function applyPreset(p: Preset) {
  form.slotCode = p.slotCode
  form.region = p.region
  form.ageBucket = p.ageBucket
  form.gender = p.gender
  form.categoryCode = p.categoryCode
  activePreset.value = p.name
}

async function run() {
  if (loading.value) return
  loading.value = true
  try {
    result.value = await submitBid({
      slotCode: form.slotCode,
      region: form.region,
      ageBucket: form.ageBucket,
      age: 28,
      gender: form.gender,
      categoryCode: form.categoryCode || undefined
    })
  } catch (e) {
    ElMessage.error(e instanceof ApiError ? e.message : '竞价请求失败')
  } finally {
    loading.value = false
  }
}

function money(v: unknown): string {
  if (v === null || v === undefined) return '—'
  const n = Number(v)
  return '¥' + (isFinite(n) ? n.toFixed(4) : '0.0000')
}
</script>

<style scoped>
.sim-layout {
  display: grid;
  grid-template-columns: 380px minmax(0, 1fr);
  gap: var(--space-4);
  align-items: start;
}

@media (max-width: 1200px) {
  .sim-layout {
    grid-template-columns: minmax(0, 1fr);
  }
}

.presets {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.preset {
  padding: 6px 10px;
  border: 1px solid var(--color-border);
  border-radius: 999px;
  background: #fff;
  color: var(--color-text-2);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.15s;
}
.preset:hover {
  border-color: var(--color-brand);
  color: var(--color-brand);
}
.preset--active {
  border-color: var(--color-brand);
  background: var(--color-brand-soft);
  color: var(--color-brand);
}

.mt16 {
  margin-top: var(--space-4);
}

.hint {
  margin: 10px 0 0;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--color-text-3);
}

/* ---------- 结算卡 ---------- */
.settle {
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--space-5);
  background: linear-gradient(180deg, #f8fbff 0%, #ffffff 60%);
}

.settle--fallback {
  background: linear-gradient(180deg, #fffaf0 0%, #ffffff 60%);
}

.settle-tag {
  display: inline-block;
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  background: var(--color-warning-soft);
  color: var(--color-warning);
  font-size: 11px;
  font-weight: 500;
}
.settle-tag--win {
  background: var(--color-success-soft);
  color: var(--color-success);
}

.settle-title {
  margin-top: 10px;
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-bold);
}
.settle-sub {
  margin-top: 2px;
  font-size: 12px;
  color: var(--color-text-3);
}
.settle-desc {
  margin: 10px 0 0;
  font-size: 13px;
  color: var(--color-text-2);
}

.settle-price {
  margin-top: var(--space-4);
  padding: var(--space-4);
  border-radius: var(--radius-md);
  background: #fff;
  border: 1px dashed var(--color-border);
}
.price-label {
  font-size: 12px;
  color: var(--color-text-3);
}
.price-value {
  font-size: 30px;
  font-weight: 700;
  color: var(--color-brand);
  line-height: 1.3;
}
.price-formula {
  font-size: 11.5px;
  color: var(--color-text-3);
}

.settle-metrics {
  display: flex;
  gap: var(--space-6);
  margin-top: var(--space-4);
}
.settle-metrics div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.settle-metrics span {
  font-size: 11px;
  color: var(--color-text-3);
}
.settle-metrics b {
  font-size: 15px;
}

.cand-title {
  margin: var(--space-5) 0 var(--space-2);
  font-size: 13px;
  font-weight: 500;
  color: var(--color-text-2);
}

.muted {
  color: var(--color-text-3);
}
.card-hint {
  font-size: var(--font-size-xs);
  color: var(--color-text-3);
  font-weight: var(--font-weight-regular);
}
</style>
