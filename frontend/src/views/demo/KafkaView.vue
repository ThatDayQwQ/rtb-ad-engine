<template>
  <div class="page">
    <DemoBanner title="Kafka 旁路演练" subtitle="暂停消费组观察积压、恢复后观察重放补齐" />
    <PageHeader title="Kafka 旁路演练" desc="竞价事件走 Kafka 旁路，消费组故障不影响主链路" />

    <!-- 控制条 -->
    <div class="card control">
      <div class="status-line">
        <span class="status-dot" :class="paused ? 'is-paused' : 'is-running'"></span>
        <span class="status-text">{{ paused ? '消费组已暂停 · 事件在 broker 堆积' : '消费组运行中' }}</span>
        <span class="status-hint">暂停作用于全部 3 个消费组</span>
      </div>
      <div class="control-actions">
        <el-button type="danger" :disabled="paused || acting" :loading="acting" @click="pause">
          暂停全部消费组
        </el-button>
        <el-button type="primary" :disabled="!paused || acting" :loading="acting" @click="resume">
          恢复全部消费组
        </el-button>
      </div>
    </div>

    <!-- 积压表 -->
    <div class="card" style="margin-top: var(--space-4)">
      <div class="card-title">
        <span>
          消费组积压
          <span class="topic-note">Topic <b>bid_event</b> · 3 个分区</span>
        </span>
        <div class="title-right">
          <el-switch v-model="autoRefresh" active-text="每 5s 刷新" @change="onAutoRefreshChange" />
          <el-button size="small" :icon="Refresh" :loading="loading" @click="load">立即刷新</el-button>
        </div>
      </div>

      <el-tabs v-model="group" @tab-change="load">
        <el-tab-pane v-for="g in GROUPS" :key="g" :label="g" :name="g" />
      </el-tabs>

      <el-table v-loading="loading" :data="rows" style="width: 100%">
        <el-table-column label="消费组" width="160">
          <template #default>
            <el-tag size="small" effect="plain" round>{{ group }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="topic" label="Topic" width="120" />
        <el-table-column prop="partition" label="分区" width="80" align="center" />
        <el-table-column label="已提交位点" width="130" align="right">
          <template #default="{ row }"><span class="tabular">{{ row.committed }}</span></template>
        </el-table-column>
        <el-table-column label="最新位点" width="130" align="right">
          <template #default="{ row }"><span class="tabular">{{ row.end }}</span></template>
        </el-table-column>
        <el-table-column label="积压 (lag)" width="120" align="right">
          <template #default="{ row }">
            <span class="tabular lag" :class="{ 'lag--high': row.lag > 0 }">{{ row.lag }}</span>
          </template>
        </el-table-column>
        <el-table-column label="分布" min-width="180">
          <template #default="{ row }">
            <el-progress
              :percentage="lagPercent(row.lag)"
              :stroke-width="6"
              :show-text="false"
              :color="row.lag > 0 ? 'var(--color-warning)' : 'var(--color-success)'"
            />
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="该消费组暂无已提交位点" :image-size="88" />
        </template>
      </el-table>

      <div class="summary">
        <span>当前组 <b>{{ group }}</b></span>
        <span>分区 <b>{{ rows.length }}</b></span>
        <span>总积压 <b :class="{ 'text-warn': totalLag > 0 }">{{ totalLag }}</b></span>
      </div>
      <p class="foot-hint">lag = 最新位点 − 已提交位点；仅返回已提交过位点的分区。</p>
    </div>

    <!-- 演示脚本 -->
    <div class="card" style="margin-top: var(--space-4)">
      <el-collapse v-model="scriptOpen">
        <el-collapse-item title="演示脚本（5 步）" name="script">
          <ol class="script">
            <li>点击「暂停全部消费组」，三个组停止消费</li>
            <li>
              去
              <router-link class="link" :to="{ name: 'demo-bid-simulator' }">竞价模拟台</router-link>
              连发几次竞价（主链路完全不受影响）
            </li>
            <li>回到本页，观察 lag 持续上升</li>
            <li>点击「恢复全部消费组」</li>
            <li>数秒内 lag 归零，说明积压被重放补齐</li>
          </ol>
        </el-collapse-item>
      </el-collapse>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Refresh } from '@element-plus/icons-vue'
import PageHeader from '@/components/PageHeader.vue'
import DemoBanner from '@/components/DemoBanner.vue'
import { getKafkaLag, pauseConsumers, resumeConsumers } from '@/api/ops'
import { ApiError } from '@/api/http'
import type { KafkaLagRow } from '@/api/types'

const GROUPS = ['billing-recon', 'hourly-preagg', 'freq-antifraud']

const PAUSED_KEY = 'rtb_kafka_paused'

const group = ref(GROUPS[0])
const rows = ref<KafkaLagRow[]>([])
const loading = ref(false)
const acting = ref(false)
/** 暂停状态是全局的（后端一次性暂停全部容器），组件重建后必须恢复，
    否则「切页再回来」会错误地显示成运行中。 */
const paused = ref(localStorage.getItem(PAUSED_KEY) === '1')
const autoRefresh = ref(false)
const scriptOpen = ref<string[]>(['script'])

let timer: number | null = null

async function load() {
  loading.value = true
  try {
    rows.value = await getKafkaLag(group.value)
  } catch (e) {
    ElMessage.error(e instanceof ApiError ? e.message : '积压查询失败')
  } finally {
    loading.value = false
  }
}

async function pause() {
  acting.value = true
  try {
    await pauseConsumers()
    paused.value = true
    localStorage.setItem(PAUSED_KEY, '1')
    ElMessage.warning('已暂停全部消费组')
    load()
  } catch (e) {
    ElMessage.error(e instanceof ApiError ? e.message : '暂停失败')
  } finally {
    acting.value = false
  }
}

async function resume() {
  acting.value = true
  try {
    await resumeConsumers()
    paused.value = false
    localStorage.setItem(PAUSED_KEY, '0')
    ElMessage.success('已恢复全部消费组')
    load()
  } catch (e) {
    ElMessage.error(e instanceof ApiError ? e.message : '恢复失败')
  } finally {
    acting.value = false
  }
}

function onAutoRefreshChange(v: boolean | string | number) {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
  if (v === true) {
    timer = window.setInterval(load, 5000)
  }
}

const totalLag = computed(() => rows.value.reduce((s, r) => s + Number(r.lag || 0), 0))

function lagPercent(lag: number): number {
  const max = Math.max(...rows.value.map((r) => r.lag), 1)
  return Math.min(100, Math.round((lag / max) * 100))
}

onMounted(load)
onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})
</script>

<style scoped>
.control {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  flex-wrap: wrap;
}

.status-line {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
}
.is-running {
  background: var(--color-success);
  box-shadow: 0 0 0 4px var(--color-success-soft);
}
.is-paused {
  background: var(--color-warning);
  box-shadow: 0 0 0 4px var(--color-warning-soft);
}
.status-text {
  font-size: 13px;
  font-weight: 500;
}
.status-hint {
  font-size: 12px;
  color: var(--color-text-3);
}

.control-actions {
  display: flex;
  gap: var(--space-2);
}

.title-right {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.lag {
  font-weight: 600;
  color: var(--color-text-1);
}
.lag--high {
  color: var(--color-warning);
}

.topic-note {
  margin-left: var(--space-3);
  font-size: 11.5px;
  font-weight: var(--font-weight-regular);
  color: var(--color-text-3);
}
.topic-note b {
  color: var(--color-text-2);
  font-weight: 500;
}

.summary {
  display: flex;
  gap: var(--space-6);
  margin-top: var(--space-3);
  font-size: 12px;
  color: var(--color-text-3);
}
.summary b {
  color: var(--color-text-1);
  font-weight: 600;
  margin-left: 2px;
}
.text-warn {
  color: var(--color-warning) !important;
}

.foot-hint {
  margin: var(--space-3) 0 0;
  font-size: 11.5px;
  color: var(--color-text-3);
}

.script {
  margin: 0;
  padding-left: 20px;
  font-size: 13px;
  line-height: 2;
  color: var(--color-text-2);
}
.link {
  color: var(--color-brand);
}
</style>
