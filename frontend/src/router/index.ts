import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'
import { getToken } from '@/api/http'

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/login/LoginView.vue'),
    meta: { public: true, title: '登录' }
  },
  {
    path: '/',
    component: () => import('@/layouts/WorkbenchLayout.vue'),
    children: [
      {
        path: '',
        name: 'dashboard',
        component: () => import('@/views/dashboard/DashboardView.vue'),
        meta: { title: '数据大盘' }
      },
      {
        path: 'campaigns',
        name: 'campaigns',
        component: () => import('@/views/campaign/CampaignListView.vue'),
        meta: { title: '广告计划管理' }
      },
      {
        path: 'campaigns/create',
        name: 'campaign-create',
        component: () => import('@/views/campaign/CampaignEditorView.vue'),
        meta: { title: '新建计划' }
      },
      {
        path: 'campaigns/:id/edit',
        name: 'campaign-edit',
        component: () => import('@/views/campaign/CampaignEditorView.vue'),
        meta: { title: '编辑计划' }
      },
      {
        path: 'billing',
        name: 'billing',
        component: () => import('@/views/billing/BillingView.vue'),
        meta: { title: '花费与账单' }
      },
      {
        path: 'demo/bid-simulator',
        name: 'demo-bid-simulator',
        component: () => import('@/views/demo/BidSimulatorView.vue'),
        meta: { title: '竞价模拟台', demo: true }
      },
      {
        path: 'demo/bid-details',
        name: 'demo-bid-details',
        component: () => import('@/views/demo/BidDetailsView.vue'),
        meta: { title: '竞价明细', demo: true }
      },
      {
        path: 'demo/kafka',
        name: 'demo-kafka',
        component: () => import('@/views/demo/KafkaView.vue'),
        meta: { title: 'Kafka 旁路演练', demo: true }
      }
    ]
  },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]

/**
 * hash 模式：构建产物塞进 Spring Boot static 时不需要配 history 回退规则。
 * 后台产品无 SEO 诉求，hash 无副作用。
 */
export const router = createRouter({
  history: createWebHashHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 })
})

/* 全局守卫：无 token 一律去登录页 */
router.beforeEach((to) => {
  const logged = !!getToken()
  if (!to.meta.public && !logged) {
    return { name: 'login', query: to.fullPath !== '/' ? { redirect: to.fullPath } : undefined }
  }
  if (to.name === 'login' && logged) {
    return { name: 'dashboard' }
  }
  document.title = `${(to.meta.title as string) || ''} · RTB 广告投放平台`
  return true
})
