import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { TOKEN_KEY, USER_KEY, clearAuthStorage } from '@/api/http'
import type { CurrentUser, LoginResult } from '@/api/types'

function readUser(): CurrentUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? (JSON.parse(raw) as CurrentUser) : null
  } catch {
    return null
  }
}

/**
 * 登录态。
 * token 存 localStorage（刷新不掉登录）；用户信息同步落一份，供顶栏展示。
 * 真正的会话在 Redis 里，前端这份只是展示用的副本。
 */
export const useUserStore = defineStore('user', () => {
  const token = ref<string>(localStorage.getItem(TOKEN_KEY) || '')
  const user = ref<CurrentUser | null>(readUser())

  const isLoggedIn = computed(() => !!token.value && !!user.value)
  const displayName = computed(() => user.value?.name || '')

  function setLogin(result: LoginResult) {
    token.value = result.token
    user.value = { id: result.id, name: result.name, phone: result.phone }
    localStorage.setItem(TOKEN_KEY, result.token)
    localStorage.setItem(USER_KEY, JSON.stringify(user.value))
  }

  function logout() {
    token.value = ''
    user.value = null
    clearAuthStorage()
  }

  return { token, user, isLoggedIn, displayName, setLogin, logout }
})
