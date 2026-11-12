<template>
  <div class="page">
    <PageHeader
      :title="isEdit ? '编辑计划' : '新建计划'"
      :desc="isEdit ? '修改计划信息与定向条件，保存后立即生效' : '填写基本信息、投放定向与出价预算，保存后进入投放'"
    >
      <template #actions>
        <el-button @click="goBack">返回列表</el-button>
      </template>
    </PageHeader>

    <!-- 403：无权访问他人计划 -->
    <div v-if="forbidden" class="card">
      <el-result icon="warning" title="无权访问该计划" sub-title="该计划不属于当前登录账户">
        <template #extra>
          <el-button type="primary" @click="goBack">返回计划列表</el-button>
        </template>
      </el-result>
    </div>

    <template v-else>
      <el-form
        ref="formRef"
        v-loading="loading"
        :model="form"
        :rules="rules"
        label-width="96px"
        class="editor"
      >
        <!-- 基本信息 -->
        <div class="card">
          <div class="card-title">基本信息</div>
          <el-row :gutter="24">
            <el-col :span="14">
              <el-form-item label="计划名称" prop="title">
                <el-input v-model="form.title" maxlength="128" show-word-limit placeholder="例如：教育行业-冬季招生" />
              </el-form-item>

              <el-form-item label="行业类目" prop="categoryCode">
                <el-select v-model="form.categoryCode" placeholder="请选择" style="width: 100%">
                  <el-option v-for="c in CATEGORIES" :key="c.value" :label="c.label" :value="c.value" />
                </el-select>
              </el-form-item>

              <el-form-item label="素材地址" prop="creativeUrl">
                <el-input v-model="form.creativeUrl" maxlength="255" placeholder="https://cdn.example.com/creative/1.jpg" />
              </el-form-item>
            </el-col>

            <el-col :span="10">
              <div class="preview">
                <div class="preview-label">素材预览</div>
                <div class="preview-box">
                  <img v-if="previewOk && form.creativeUrl" :src="form.creativeUrl" alt="素材预览" @error="previewOk = false" @load="previewOk = true" />
                  <div v-else class="preview-empty">
                    <el-icon :size="26"><Picture /></el-icon>
                    <span>填入素材地址后预览</span>
                  </div>
                </div>
              </div>
            </el-col>
          </el-row>
        </div>

        <!-- 投放定向 -->
        <div class="card" style="margin-top: var(--space-4)">
          <div class="card-title">
            <span>投放定向</span>
            <span class="card-hint">地域、年龄段、性别至少各选一项，否则计划无法被竞价命中</span>
          </div>
          <el-form-item label="地域" prop="region">
            <el-select v-model="form.region" placeholder="请选择投放地域" style="width: 260px">
              <el-option v-for="r in REGIONS" :key="r.value" :label="r.label" :value="r.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="年龄段" prop="ageBucket">
            <el-select v-model="form.ageBucket" placeholder="请选择年龄段" style="width: 260px">
              <el-option v-for="a in AGE_BUCKETS" :key="a" :label="a" :value="a" />
            </el-select>
          </el-form-item>
          <el-form-item label="性别" prop="gender">
            <el-radio-group v-model="form.gender">
              <el-radio value="male">男</el-radio>
              <el-radio value="female">女</el-radio>
            </el-radio-group>
          </el-form-item>
        </div>

        <!-- 出价与预算 -->
        <div class="card" style="margin-top: var(--space-4)">
          <div class="card-title">
            <span>出价与预算</span>
            <span class="card-hint">出价为单次展现价格，界面 CPM 仅为换算参考</span>
          </div>
          <el-form-item label="单次出价" prop="bid">
            <el-input-number
              v-model="form.bid"
              :min="0.0001"
              :max="999999"
              :precision="4"
              :step="0.1"
              controls-position="right"
              style="width: 220px"
            />
            <span class="field-suffix">元 / 次</span>
            <span class="field-hint">≈ CPM ¥{{ (Number(form.bid || 0) * 1000).toFixed(2) }}</span>
          </el-form-item>

          <el-form-item label="日预算" prop="dailyBudget">
            <el-input-number
              v-model="form.dailyBudget"
              :min="1"
              :max="99999999"
              :precision="2"
              :step="100"
              controls-position="right"
              style="width: 220px"
            />
            <span class="field-suffix">元 / 天</span>
          </el-form-item>
        </div>

        <div class="editor-actions">
          <el-button size="large" @click="goBack">取消</el-button>
          <el-button type="primary" size="large" :loading="saving" @click="submit">
            {{ isEdit ? '保存修改' : '保存并投放' }}
          </el-button>
        </div>
      </el-form>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { Picture } from '@element-plus/icons-vue'
import PageHeader from '@/components/PageHeader.vue'
import { createAd, getAd, updateAd } from '@/api/campaign'
import { ApiError } from '@/api/http'
import type { AdUpsertRequest, TargetItem } from '@/api/types'

const route = useRoute()
const router = useRouter()

const isEdit = computed(() => !!route.params.id)
const formRef = ref<FormInstance>()
const loading = ref(false)
const saving = ref(false)
const forbidden = ref(false)
const previewOk = ref(true)

/** 与后端 seed / 建表口径一致的可选值 */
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
const REGIONS = [
  { value: '110000', label: '北京' },
  { value: '310000', label: '上海' },
  { value: '440100', label: '广州' },
  { value: '510100', label: '成都' },
  { value: '330100', label: '杭州' }
]
const AGE_BUCKETS = ['18-24', '25-30', '31-35', '36-40', '41-45', '46-50', '51+']

const form = reactive({
  title: '',
  creativeUrl: '',
  categoryCode: 'edu',
  bid: 1 as number,
  dailyBudget: 1000 as number,
  region: '110000',
  ageBucket: '25-30',
  gender: 'male' as 'male' | 'female'
})

const rules: FormRules = {
  title: [
    { required: true, message: '请输入计划名称', trigger: 'blur' },
    { max: 128, message: '长度不能超过 128', trigger: 'blur' }
  ],
  creativeUrl: [
    { required: true, message: '请输入素材地址', trigger: 'blur' },
    { max: 255, message: '长度不能超过 255', trigger: 'blur' }
  ],
  categoryCode: [{ required: true, message: '请选择行业类目', trigger: 'change' }],
  bid: [{ required: true, message: '请输入出价', trigger: 'blur' }],
  dailyBudget: [{ required: true, message: '请输入日预算', trigger: 'blur' }],
  region: [{ required: true, message: '请选择地域', trigger: 'change' }],
  ageBucket: [{ required: true, message: '请选择年龄段', trigger: 'change' }],
  gender: [{ required: true, message: '请选择性别', trigger: 'change' }]
}

async function loadDetail(id: number) {
  loading.value = true
  try {
    const detail = await getAd(id)
    const ad = detail.ad
    form.title = ad.title
    form.creativeUrl = ad.creativeUrl
    form.categoryCode = ad.categoryCode
    form.bid = Number(ad.bid)
    form.dailyBudget = Number(ad.dailyBudget)
    for (const t of detail.targets ?? []) {
      if (t.dimType === 1) form.region = t.dimValue
      if (t.dimType === 2) form.ageBucket = t.dimValue
      if (t.dimType === 3) form.gender = t.dimValue === 'female' ? 'female' : 'male'
    }
  } catch (e) {
    if (e instanceof ApiError && e.code === 403) {
      forbidden.value = true
    } else {
      ElMessage.error(e instanceof ApiError ? e.message : '计划详情加载失败')
    }
  } finally {
    loading.value = false
  }
}

function buildPayload(): AdUpsertRequest {
  const targets: TargetItem[] = [
    { dimType: 1, dimValue: form.region },
    { dimType: 2, dimValue: form.ageBucket },
    { dimType: 3, dimValue: form.gender }
  ]
  return {
    title: form.title.trim(),
    creativeUrl: form.creativeUrl.trim(),
    categoryCode: form.categoryCode,
    bid: Number(form.bid),
    dailyBudget: Number(form.dailyBudget),
    status: 1,
    targets
  }
}

async function submit() {
  if (saving.value) return
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  saving.value = true
  try {
    if (isEdit.value) {
      await updateAd(Number(route.params.id), buildPayload())
      ElMessage.success('计划已保存')
    } else {
      await createAd(buildPayload())
      ElMessage.success('计划已创建并投放')
    }
    router.push({ name: 'campaigns' })
  } catch (e) {
    ElMessage.error(e instanceof ApiError ? e.message : '保存失败')
  } finally {
    saving.value = false
  }
}

function goBack() {
  router.push({ name: 'campaigns' })
}

onMounted(() => {
  if (isEdit.value) loadDetail(Number(route.params.id))
})
</script>

<style scoped>
.editor {
  max-width: 1080px;
}

.card-hint {
  font-size: var(--font-size-xs);
  color: var(--color-text-3);
  font-weight: var(--font-weight-regular);
}

.preview {
  padding-right: 8px;
}
.preview-label {
  font-size: 12px;
  color: var(--color-text-3);
  margin-bottom: 6px;
}
.preview-box {
  height: 168px;
  border: 1px dashed var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg-page);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.preview-box img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.preview-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  color: var(--color-text-3);
  font-size: 12px;
}

.field-suffix {
  margin-left: 8px;
  font-size: 12px;
  color: var(--color-text-3);
}
.field-hint {
  margin-left: 12px;
  font-size: 12px;
  color: var(--color-brand);
}

.editor-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-2);
  margin-top: var(--space-5);
  padding: var(--space-3) 0;
  position: sticky;
  bottom: 0;
  background: linear-gradient(180deg, rgba(245, 247, 250, 0) 0%, var(--color-bg-page) 40%);
  z-index: 5;
}
</style>
