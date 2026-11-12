import { http } from './http'
import type { Ad, AdDetail, AdQuery, AdUpsertRequest, PageResult } from './types'

/** 计划列表：advertiserId 由后端会话覆盖，前端不传 */
export function listAds(query: AdQuery) {
  return http.get<PageResult<Ad>>('/admin/ad', query as Record<string, unknown>)
}

export function getAd(id: number) {
  return http.get<AdDetail>(`/admin/ad/${id}`)
}

export function createAd(body: AdUpsertRequest) {
  return http.post<{ id: number }>('/admin/ad', body)
}

export function updateAd(id: number, body: AdUpsertRequest) {
  return http.put<{ id: number; updated: boolean }>(`/admin/ad/${id}`, body)
}

export function deleteAd(id: number) {
  return http.delete<{ id: number; deleted: boolean }>(`/admin/ad/${id}`)
}

/** 上下架：只接受 1(在投) / 2(暂停) */
export function setAdStatus(id: number, status: 1 | 2) {
  return http.put<{ id: number; status: number }>(`/admin/ad/${id}/status`, undefined, { status })
}
