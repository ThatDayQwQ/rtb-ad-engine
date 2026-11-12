import { http } from './http'
import type { LoginResult } from './types'

/** 登录：后端是 @RequestParam（query 传参），不是 JSON body */
export function login(phone: string, password: string) {
  return http.post<LoginResult>('/admin/login', undefined, { phone, password })
}
