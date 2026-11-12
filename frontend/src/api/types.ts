/** 与后端 DTO 对齐的类型定义。字段名以 src/main/java 为准。 */

/* ---------------- 通用 ---------------- */
export interface PageResult<T> {
  total: number
  pageNum: number
  pageSize: number
  pages: number
  list: T[]
}

/* ---------------- 账户 / 会话 ---------------- */
export interface LoginResult {
  token: string
  id: number
  name: string
  phone: string
}

export interface CurrentUser {
  id: number
  name: string
  phone: string
}

/* ---------------- 广告计划 ---------------- */
/** 1 在投 / 2 暂停 / 3 已耗尽（系统状态，前端不可指定） */
export type AdStatus = 1 | 2 | 3

export interface Ad {
  id: number
  advertiserId: number
  title: string
  creativeUrl: string
  categoryCode: string
  bid: number
  dailyBudget: number
  status: AdStatus
  createdAt?: string
  updatedAt?: string
}

export interface TargetItem {
  dimType: number
  dimValue: string
}

export interface AdDetail {
  ad: Ad
  targets: TargetItem[]
}

export interface AdQuery {
  advertiserId?: number
  status?: number
  titleLike?: string
  pageNum?: number
  pageSize?: number
}

export interface AdUpsertRequest {
  title: string
  creativeUrl: string
  categoryCode: string
  bid: number
  dailyBudget: number
  status?: number
  targets: TargetItem[]
}

/* ---------------- 报表：大盘 ---------------- */
export interface OverviewCards {
  spend: number
  impressions: number
}

export interface TrendPoint {
  statHour: string
  spend: number
  impressions: number
}

export interface TopPlan {
  adId: number
  title: string
  spend: number
  impressions: number
}

export interface OverviewResult {
  cards: OverviewCards
  trend: TrendPoint[]
  topPlans: TopPlan[]
}

/* ---------------- 报表：竞价明细 ---------------- */
export interface BidDetailRow {
  id: number
  request_id: string
  ad_id: number | null
  advertiser_id: number | null
  slot_code: string
  region: string
  age: number
  gender: number
  candidate_cnt: number
  match_cnt: number
  has_ad: number
  win_bid: number | null
  pay_price: number | null
  cost_ms: number
  candidate_cost: number
  bill_cost: number
  bid_at: string
}

export interface BidDetailsCursor {
  bidAt: string
  id: number
}

export interface BidDetailsResult {
  list: BidDetailRow[]
  nextCursor: BidDetailsCursor | null
}

export interface BidDetailsQuery {
  startAt?: string
  endAt?: string
  adId?: number
  slotCode?: string
  result?: number
  cursorBidAt?: string
  cursorId?: number
  pageSize?: number
}

/* ---------------- 报表：账单 ---------------- */
export interface BillingPlan {
  adId: number
  title: string
  status: AdStatus
  dailyBudget: number
  spend: number
  impressions: number
}

export interface BillingFlow {
  event_id: string
  ad_id: number | null
  pay_price: number | null
  ts: number | null
  tsText?: string
}

export interface BillingResult {
  summary: OverviewCards
  plans: BillingPlan[]
  flows: BillingFlow[]
}

/* ---------------- 竞价（免登录） ---------------- */
export interface BidRequestBody {
  slotCode: string
  region: string
  /** 原始年龄；服务端会按分桶规则换算 */
  age?: number
  /** 直接给 ad_target 的原值，优先级高于 age */
  ageBucket?: string
  gender: number
  categoryCode?: string
}

export interface BidCandidate {
  rank?: number
  adId: number
  advertiserId: number
  bid: number
  title?: string
  categoryCode?: string
}

export interface BidResult {
  requestId: string
  hasAd: boolean
  fallback: boolean
  winner: BidCandidate | null
  candidateCnt: number
  matchCnt: number
  topCandidates: BidCandidate[]
  priceMode: number
  payPrice: number | null
  cost?: { total?: number }
}

/* ---------------- 运维演示 ---------------- */
export interface KafkaLagRow {
  topic: string
  partition: number
  committed: number
  end: number
  lag: number
}
