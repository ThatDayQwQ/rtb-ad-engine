<template>
  <div class="login-page">
    <!-- ============ 左：品牌区 ============ -->
    <section class="hero">
      <div class="hero-inner">
        <div class="logo-row">
          <div class="logo-mark">RTB</div>
          <div>
            <div class="logo-name">广告投放平台</div>
            <div class="logo-sub">实时竞价 · 商业化后台</div>
          </div>
        </div>

        <h1 class="headline">
          让每一分预算<br />
          都花在值得的人身上
        </h1>
        <p class="lede">
          广告主在这里建计划、圈人群、报出价。当用户触达广告位，
          系统在 1 秒内完成匹配、防超投与二价计费。
        </p>

        <ul class="features">
          <li>
            <span class="dot"></span>
            <div>
              <b>二价计费</b>
              <span>实际扣费 = min(你的出价, 次名出价 + 1 分钱)，赢家不必付自己的报价。</span>
            </div>
          </li>
          <li>
            <span class="dot"></span>
            <div>
              <b>实时防超投</b>
              <span>一次原子操作完成「读额度 → 校验 → 扣减 → 记消耗」，并发下不会超扣。</span>
            </div>
          </li>
          <li>
            <span class="dot"></span>
            <div>
              <b>异常不空返</b>
              <span>检索超时、没有匹配计划、预算用尽，统一返回保底广告且不扣费。</span>
            </div>
          </li>
        </ul>
      </div>

      <div class="hero-foot">© 2026 RTB Ad Platform</div>
    </section>

    <!-- ============ 右：登录表单 ============ -->
    <section class="panel">
      <div class="form-wrap">
        <h2 class="form-title">登录投放后台</h2>
        <p class="form-sub">使用广告主账户手机号与密码登录</p>

        <el-form
          ref="formRef"
          :model="form"
          :rules="rules"
          label-position="top"
          size="large"
          @submit.prevent="onSubmit"
        >
          <el-form-item label="手机号" prop="phone">
            <el-input
              v-model="form.phone"
              placeholder="请输入手机号"
              autocomplete="username"
              :prefix-icon="Iphone"
              maxlength="11"
              clearable
            />
          </el-form-item>

          <el-form-item label="密码" prop="password">
            <el-input
              v-model="form.password"
              type="password"
              placeholder="请输入密码"
              autocomplete="current-password"
              :prefix-icon="Lock"
              show-password
              @keyup.enter="onSubmit"
            />
          </el-form-item>

          <div v-if="errorMsg" class="form-error">
            <el-icon><WarningFilled /></el-icon>
            <span>{{ errorMsg }}</span>
          </div>

          <el-button
            type="primary"
            size="large"
            class="submit-btn"
            :loading="loading"
            @click="onSubmit"
          >
            登 录
          </el-button>
        </el-form>

        <p class="form-tip">
          还没有账户？请联系平台运营开通。本系统仅面向签约广告主。
        </p>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { Iphone, Lock, WarningFilled } from '@element-plus/icons-vue'
import { login } from '@/api/auth'
import { ApiError } from '@/api/http'
import { useUserStore } from '@/stores/user'

const router = useRouter()
const route = useRoute()
const userStore = useUserStore()

const formRef = ref<FormInstance>()
const loading = ref(false)
const errorMsg = ref('')

const form = reactive({
  phone: '',
  password: ''
})

const rules: FormRules = {
  phone: [
    { required: true, message: '请输入手机号', trigger: 'blur' },
    { pattern: /^1\d{10}$/, message: '手机号格式不正确', trigger: 'blur' }
  ],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
}

async function onSubmit() {
  if (loading.value) return
  errorMsg.value = ''

  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  loading.value = true
  try {
    const result = await login(form.phone.trim(), form.password)
    userStore.setLogin(result)
    ElMessage.success(`欢迎回来，${result.name}`)
    const redirect = (route.query.redirect as string) || '/'
    router.replace(redirect)
  } catch (e) {
    // 后端把「手机号未注册 / 密码错误 / 账户禁用」都收敛为 400 + 具体文案
    errorMsg.value = e instanceof ApiError ? e.message : '登录失败，请稍后重试'
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.login-page {
  display: flex;
  height: 100vh;
  overflow: hidden;
}

/* ---------- 左侧品牌区 ---------- */
.hero {
  flex: 0 0 55%;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 48px 56px 28px;
  background:
    radial-gradient(1200px 600px at 12% 8%, rgba(59, 130, 246, 0.28), transparent 60%),
    linear-gradient(160deg, #16233f 0%, #0f172a 60%, #0b1120 100%);
  color: #fff;
  position: relative;
  overflow: hidden;
}

.hero::after {
  content: '';
  position: absolute;
  right: -120px;
  bottom: -140px;
  width: 420px;
  height: 420px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(37, 99, 235, 0.22), transparent 68%);
}

.hero-inner {
  position: relative;
  z-index: 1;
  max-width: 520px;
}

.logo-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 56px;
}

.logo-mark {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: var(--color-brand);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.5px;
}

.logo-name {
  font-size: 15px;
  font-weight: 600;
  line-height: 1.2;
}
.logo-sub {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.55);
}

.headline {
  margin: 0 0 18px;
  font-size: 38px;
  line-height: 1.28;
  font-weight: 700;
  letter-spacing: 0.5px;
}

.lede {
  margin: 0 0 44px;
  font-size: 14px;
  line-height: 1.8;
  color: rgba(255, 255, 255, 0.68);
  max-width: 460px;
}

.features {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.features li {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}

.dot {
  width: 6px;
  height: 6px;
  margin-top: 8px;
  border-radius: 50%;
  background: var(--color-brand);
  box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.18);
  flex: none;
}

.features b {
  display: block;
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 2px;
}

.features span {
  font-size: 12.5px;
  line-height: 1.7;
  color: rgba(255, 255, 255, 0.62);
}

.hero-foot {
  position: relative;
  z-index: 1;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.35);
}

/* ---------- 右侧表单区 ---------- */
.panel {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--color-bg-card);
  padding: 40px;
}

.form-wrap {
  width: 100%;
  max-width: 360px;
}

.form-title {
  margin: 0 0 6px;
  font-size: 24px;
  font-weight: 700;
  color: var(--color-text-1);
}

.form-sub {
  margin: 0 0 32px;
  font-size: 13px;
  color: var(--color-text-3);
}

.form-error {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin: -4px 0 16px;
  padding: 8px 10px;
  border-radius: var(--radius-md);
  background: var(--color-danger-soft);
  color: var(--color-danger);
  font-size: 12.5px;
  line-height: 1.5;
}
.form-error .el-icon {
  margin-top: 2px;
  flex: none;
}

.submit-btn {
  width: 100%;
  margin-top: 4px;
  height: 42px;
  font-size: 15px;
  letter-spacing: 2px;
}

.form-tip {
  margin: 28px 0 0;
  font-size: 12px;
  line-height: 1.7;
  color: var(--color-text-3);
}

:deep(.el-form-item__label) {
  font-size: 13px;
  color: var(--color-text-2);
  padding-bottom: 6px;
}
</style>
