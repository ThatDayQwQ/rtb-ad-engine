<template>
  <div class="page">
    <PageHeader title="广告计划管理" desc="管理本账户的投放计划、定向与预算">
      <template #actions>
        <el-button type="primary" :icon="Plus" @click="goCreate">新建计划</el-button>
      </template>
    </PageHeader>

    <div class="card">
      <!-- 筛选区 -->
      <div class="filter-bar">
        <el-radio-group v-model="status" size="default" @change="onFilterChange">
          <el-radio-button :value="-1">全部</el-radio-button>
          <el-radio-button :value="1">投放中</el-radio-button>
          <el-radio-button :value="2">已暂停</el-radio-button>
          <el-radio-button :value="3">预算用尽</el-radio-button>
        </el-radio-group>

        <div class="filter-right">
          <el-input
            v-model="keyword"
            placeholder="搜索计划名称"
            clearable
            :prefix-icon="Search"
            style="width: 240px"
            @keyup.enter="onSearch"
            @clear="onSearch"
          />
          <el-button :icon="Search" @click="onSearch">查询</el-button>
          <el-button :icon="Refresh" @click="onReset">重置</el-button>
        </div>
      </div>

      <!-- 表格 -->
      <el-table
        v-loading="loading"
        :data="rows"
        row-key="id"
        style="width: 100%"
        :header-cell-style="{ background: 'var(--color-bg-table-head)' }"
      >
        <el-table-column prop="title" label="计划名称" min-width="220" show-overflow-tooltip>
          <template #default="{ row }">
            <div class="name-cell">
              <span class="plan-name">{{ row.title }}</span>
              <span class="plan-meta">ID {{ row.id }} · {{ row.categoryCode }}</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="状态" width="120">
          <template #default="{ row }">
            <StatusTag :status="row.status" />
          </template>
        </el-table-column>

        <el-table-column label="单次出价" width="140" align="right">
          <template #default="{ row }">
            <span class="tabular">{{ money(row.bid) }}</span>
          </template>
        </el-table-column>

        <el-table-column label="日预算" width="150" align="right">
          <template #default="{ row }">
            <span class="tabular">{{ money(row.dailyBudget) }}</span>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="goEdit(row)">编辑</el-button>
            <el-button
              v-if="row.status === 1"
              link
              type="warning"
              size="small"
              @click="toggleStatus(row, 2)"
            >
              暂停
            </el-button>
            <el-button
              v-else-if="row.status === 2"
              link
              type="success"
              size="small"
              @click="toggleStatus(row, 1)"
            >
              开启
            </el-button>
            <el-button link type="danger" size="small" @click="remove(row)">删除</el-button>
          </template>
        </el-table-column>

        <template #empty>
          <el-empty description="暂无计划，先新建一条试试" :image-size="96">
            <el-button type="primary" @click="goCreate">新建计划</el-button>
          </el-empty>
        </template>
      </el-table>

      <!-- 分页 -->
      <div v-if="total > 0" class="pagination">
        <el-pagination
          v-model:current-page="pageNum"
          v-model:page-size="pageSize"
          :total="total"
          :page-sizes="[10, 20, 50]"
          layout="total, sizes, prev, pager, next, jumper"
          background
          @current-change="load"
          @size-change="onSizeChange"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Refresh, Search } from '@element-plus/icons-vue'
import PageHeader from '@/components/PageHeader.vue'
import StatusTag from '@/components/StatusTag.vue'
import { deleteAd, listAds, setAdStatus } from '@/api/campaign'
import { ApiError } from '@/api/http'
import type { Ad } from '@/api/types'

const router = useRouter()

const loading = ref(false)
const rows = ref<Ad[]>([])
const total = ref(0)
const pageNum = ref(1)
const pageSize = ref(10)
const status = ref<number>(-1)
const keyword = ref('')

async function load() {
  loading.value = true
  try {
    const res = await listAds({
      status: status.value === -1 ? undefined : status.value,
      titleLike: keyword.value.trim() || undefined,
      pageNum: pageNum.value,
      pageSize: pageSize.value
    })
    rows.value = res.list ?? []
    total.value = res.total ?? 0
  } catch (e) {
    ElMessage.error(e instanceof ApiError ? e.message : '计划列表加载失败')
  } finally {
    loading.value = false
  }
}

function onFilterChange() {
  pageNum.value = 1
  load()
}

function onSearch() {
  pageNum.value = 1
  load()
}

function onReset() {
  status.value = -1
  keyword.value = ''
  pageNum.value = 1
  load()
}

function onSizeChange() {
  pageNum.value = 1
  load()
}

async function toggleStatus(row: Ad, next: 1 | 2) {
  try {
    await setAdStatus(row.id, next)
    ElMessage.success(next === 2 ? '已暂停投放' : '已开启投放')
    load()
  } catch (e) {
    ElMessage.error(e instanceof ApiError ? e.message : '操作失败')
  }
}

async function remove(row: Ad) {
  try {
    await ElMessageBox.confirm(
      `删除后不可恢复，计划「${row.title}」的全部定向条件也会一并清除。`,
      '删除计划',
      { confirmButtonText: '确认删除', cancelButtonText: '取消', type: 'warning', confirmButtonClass: 'el-button--danger' }
    )
  } catch {
    return
  }
  try {
    await deleteAd(row.id)
    ElMessage.success('已删除')
    if (rows.value.length === 1 && pageNum.value > 1) pageNum.value -= 1
    load()
  } catch (e) {
    ElMessage.error(e instanceof ApiError ? e.message : '删除失败')
  }
}

function goCreate() {
  router.push({ name: 'campaign-create' })
}

function goEdit(row: Ad) {
  router.push({ name: 'campaign-edit', params: { id: row.id } })
}

function money(v: unknown): string {
  const n = Number(v ?? 0)
  return '¥' + (isFinite(n) ? n.toFixed(2) : '0.00')
}

onMounted(load)
</script>

<style scoped>
.filter-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  margin-bottom: var(--space-4);
  flex-wrap: wrap;
}

.filter-right {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.name-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.plan-name {
  font-weight: var(--font-weight-medium);
  color: var(--color-text-1);
}
.plan-meta {
  font-size: 11px;
  color: var(--color-text-3);
}

.pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: var(--space-4);
}
</style>
