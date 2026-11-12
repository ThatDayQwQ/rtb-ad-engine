import { http } from './http'
import type {
  BidDetailsQuery,
  BidDetailsResult,
  BillingResult,
  OverviewResult
} from './types'

/** B1 数据大盘（后端带 60s 空值缓存） */
export function getOverview() {
  return http.get<OverviewResult>('/api/report/overview')
}

/** B2 竞价明细：游标翻页，全量数据 */
export function getBidDetails(query: BidDetailsQuery) {
  return http.get<BidDetailsResult>('/api/bid-details', query as Record<string, unknown>)
}

/** B3 花费与账单 */
export function getBilling(pageSize?: number) {
  return http.get<BillingResult>('/api/billing', pageSize ? { pageSize } : undefined)
}
