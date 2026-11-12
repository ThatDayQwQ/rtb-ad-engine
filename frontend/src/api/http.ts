import axios, { type AxiosRequestConfig } from 'axios'

/** 后端统一响应外壳 */
export interface ApiResponse<T> {
  code: number
  msg: string
  data: T
  wallMs?: number
}

/** 统一业务异常：页面 catch 后按 code 分支处理 */
export class ApiError extends Error {
  code: number
  constructor(code: number, msg: string) {
    super(msg)
    this.name = 'ApiError'
    this.code = code
  }
}

export const TOKEN_KEY = 'rtb_token'
export const USER_KEY = 'rtb_user'

export function getToken(): string {
  return localStorage.getItem(TOKEN_KEY) || ''
}

export function clearAuthStorage(): void {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}

const instance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE || '',
  timeout: 20000
})

/* ---------- 请求拦截：统一注入 token ---------- */
instance.interceptors.request.use((config) => {
  const token = getToken()
  if (token) {
    config.headers = config.headers || {}
    config.headers.authorization = token
  }
  return config
})

/* ---------- 响应拦截：拆 ApiResponse + 401 统一处理 ---------- */
instance.interceptors.response.use(
  (response) => {
    const body = response.data as ApiResponse<unknown>
    if (body && typeof body === 'object' && 'code' in body) {
      if (body.code === 0) return body.data as never
      throw new ApiError(body.code, body.msg || '请求失败')
    }
    return body as never
  },
  (error) => {
    // 后端返回了 HTTP 错误（4xx/5xx）
    if (error.response) {
      const status: number = error.response.status
      const body = error.response.data as ApiResponse<unknown> | undefined
      if (status === 401) {
        clearAuthStorage()
        if (!location.hash.startsWith('#/login')) {
          location.hash = '#/login'
        }
        return Promise.reject(new ApiError(401, '登录已过期，请重新登录'))
      }
      return Promise.reject(
        new ApiError(body?.code ?? status, body?.msg || `请求失败（HTTP ${status}）`)
      )
    }
    // 网络层失败：后端没起 / 端口不通
    return Promise.reject(new ApiError(-1, '网络异常，请确认后端服务已启动'))
  }
)

async function request<T>(config: AxiosRequestConfig): Promise<T> {
  const data = await instance.request(config)
  return data as unknown as T
}

export const http = {
  get: <T>(url: string, params?: Record<string, unknown>) =>
    request<T>({ method: 'get', url, params }),
  post: <T>(url: string, data?: unknown, params?: Record<string, unknown>) =>
    request<T>({ method: 'post', url, data, params }),
  put: <T>(url: string, data?: unknown, params?: Record<string, unknown>) =>
    request<T>({ method: 'put', url, data, params }),
  delete: <T>(url: string, params?: Record<string, unknown>) =>
    request<T>({ method: 'delete', url, params })
}
