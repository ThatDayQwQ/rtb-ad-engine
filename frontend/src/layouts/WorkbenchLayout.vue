<template>
  <el-container class="workbench">
    <!-- ================= 侧边栏 ================= -->
    <el-aside :width="collapsed ? '64px' : '220px'" class="sidebar">
      <div class="brand">
        <div class="brand-mark">RTB</div>
        <div v-show="!collapsed" class="brand-text">
          <div class="brand-name">广告投放平台</div>
          <div class="brand-sub">RTB AD PLATFORM</div>
        </div>
      </div>

      <el-menu
        :default-active="activeMenu"
        :collapse="collapsed"
        :collapse-transition="false"
        background-color="#1d2129"
        text-color="#a6adb8"
        active-text-color="#ffffff"
        router
        class="side-menu"
      >
        <el-menu-item-group>
          <template #title>
            <span v-show="!collapsed" class="group-title">广告主控制台</span>
          </template>
          <el-menu-item index="/">
            <el-icon><Odometer /></el-icon>
            <template #title>数据大盘</template>
          </el-menu-item>
          <el-menu-item index="/campaigns">
            <el-icon><Promotion /></el-icon>
            <template #title>广告计划管理</template>
          </el-menu-item>
          <el-menu-item index="/billing">
            <el-icon><Wallet /></el-icon>
            <template #title>花费与账单</template>
          </el-menu-item>
        </el-menu-item-group>

        <div v-show="!collapsed" class="group-divider"></div>

        <el-menu-item-group>
          <template #title>
            <span v-show="!collapsed" class="group-title group-title--demo">
              演示工具
              <span class="demo-chip">Demo</span>
            </span>
          </template>
          <el-menu-item index="/demo/bid-simulator">
            <el-icon><VideoPlay /></el-icon>
            <template #title>竞价模拟台</template>
          </el-menu-item>
          <el-menu-item index="/demo/bid-details">
            <el-icon><Document /></el-icon>
            <template #title>竞价明细</template>
          </el-menu-item>
          <el-menu-item index="/demo/kafka">
            <el-icon><Connection /></el-icon>
            <template #title>Kafka 旁路演练</template>
          </el-menu-item>
        </el-menu-item-group>
      </el-menu>

      <div class="sidebar-foot">
        <el-tooltip :content="collapsed ? '展开菜单' : '收起菜单'" placement="right">
          <button class="collapse-btn" type="button" @click="collapsed = !collapsed">
            <el-icon><Expand v-if="collapsed" /><Fold v-else /></el-icon>
          </button>
        </el-tooltip>
      </div>
    </el-aside>

    <!-- ================= 右侧主区 ================= -->
    <el-container class="main-wrap">
      <el-header height="56px" class="topbar">
        <div class="crumb">{{ currentTitle }}</div>
        <div class="topbar-right">
          <el-dropdown trigger="click" @command="onCommand">
            <span class="account">
              <span class="avatar">{{ initial }}</span>
              <span class="account-name">{{ userStore.displayName }}</span>
              <el-icon class="caret"><ArrowDown /></el-icon>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="logout">
                  <el-icon><SwitchButton /></el-icon>退出登录
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </el-header>

      <el-main class="content">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import { useUserStore } from '@/stores/user'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const collapsed = ref(false)

/** 子路由高亮父级菜单（如 /campaigns/12/edit 高亮「广告计划管理」） */
const activeMenu = computed(() => {
  const path = route.path
  if (path.startsWith('/campaigns')) return '/campaigns'
  if (path.startsWith('/demo/')) return path
  return path
})

const currentTitle = computed(() => (route.meta.title as string) || '')

const initial = computed(() => (userStore.displayName || '?').slice(0, 1))

async function onCommand(command: string) {
  if (command !== 'logout') return
  try {
    await ElMessageBox.confirm('退出后需要重新登录，确定退出吗？', '退出登录', {
      confirmButtonText: '退出',
      cancelButtonText: '取消',
      type: 'warning'
    })
  } catch {
    return
  }
  userStore.logout()
  router.push({ name: 'login' })
}
</script>

<style scoped>
.workbench {
  height: 100vh;
  overflow: hidden;
}

/* ---------- 侧边栏 ---------- */
.sidebar {
  display: flex;
  flex-direction: column;
  background: var(--color-bg-sidebar);
  transition: width 0.2s ease;
  overflow: hidden;
}

.brand {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  height: var(--layout-header-height);
  padding: 0 16px;
  flex: none;
}

.brand-mark {
  width: 32px;
  height: 32px;
  border-radius: var(--radius-md);
  background: var(--color-brand);
  color: #fff;
  font-size: 12px;
  font-weight: var(--font-weight-bold);
  display: flex;
  align-items: center;
  justify-content: center;
  letter-spacing: 0.5px;
  flex: none;
}

.brand-text {
  min-width: 0;
}
.brand-name {
  color: #fff;
  font-size: 14px;
  font-weight: var(--font-weight-bold);
  line-height: 1.2;
  white-space: nowrap;
}
.brand-sub {
  color: #6b7280;
  font-size: 9px;
  letter-spacing: 0.6px;
  white-space: nowrap;
}

.side-menu {
  flex: 1;
  border-right: none;
  overflow-y: auto;
  overflow-x: hidden;
}

/* 分组标题：小号灰字 */
:deep(.el-menu-item-group__title) {
  padding: 12px 16px 4px;
  height: auto;
  line-height: 1.4;
}

.group-title {
  font-size: 11px;
  color: #6b7280;
  letter-spacing: 0.4px;
  white-space: nowrap;
}

.group-title--demo {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.demo-chip {
  display: inline-block;
  padding: 0 5px;
  font-size: 9px;
  line-height: 14px;
  color: #9aa3af;
  border: 1px solid #3a4150;
  border-radius: 3px;
}

.group-divider {
  height: 1px;
  margin: 10px 16px;
  background: #2b303b;
}

/* 菜单项：48 高，选中左侧 3px 品牌色指示条 */
:deep(.el-menu-item) {
  height: 44px;
  line-height: 44px;
  margin: 2px 8px;
  border-radius: var(--radius-md);
  font-size: 13px;
}
:deep(.el-menu-item:hover) {
  background: var(--color-bg-sidebar-hover) !important;
}
:deep(.el-menu-item.is-active) {
  background: rgba(37, 99, 235, 0.16) !important;
  color: #fff !important;
  font-weight: var(--font-weight-medium);
}
:deep(.el-menu-item.is-active::before) {
  content: '';
  position: absolute;
  left: -8px;
  top: 50%;
  transform: translateY(-50%);
  width: 3px;
  height: 20px;
  border-radius: 0 2px 2px 0;
  background: var(--color-brand);
}

.sidebar-foot {
  flex: none;
  padding: 8px;
  border-top: 1px solid #2b303b;
}
.collapse-btn {
  width: 100%;
  height: 34px;
  border: none;
  border-radius: var(--radius-md);
  background: transparent;
  color: #9aa3af;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
}
.collapse-btn:hover {
  background: var(--color-bg-sidebar-hover);
  color: #fff;
}

/* ---------- 顶栏 ---------- */
.main-wrap {
  min-width: 0;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 var(--space-6);
  background: var(--color-bg-card);
  border-bottom: 1px solid var(--color-border);
  flex: none;
}

.crumb {
  font-size: var(--font-size-sm);
  color: var(--color-text-2);
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: var(--space-4);
}

.account {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  cursor: pointer;
  outline: none;
  color: var(--color-text-1);
  font-size: var(--font-size-sm);
}

.avatar {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--color-brand-soft-2);
  color: var(--color-brand);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.account-name {
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.caret {
  font-size: 12px;
  color: var(--color-text-3);
}

/* ---------- 内容区 ---------- */
.content {
  background: var(--color-bg-page);
  padding: 0;
  overflow-y: auto;
}
</style>
