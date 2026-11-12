import { http } from './http'
import type { BidRequestBody, BidResult, KafkaLagRow } from './types'

/** 竞价接口：唯一免登录业务接口，演示台直接调 */
export function submitBid(body: BidRequestBody) {
  return http.post<BidResult>('/bid', body)
}

/** 暂停全部监听容器 */
export function pauseConsumers() {
  return http.post<{ status: string }>('/admin/consumer/pause')
}

/** 恢复全部监听容器 */
export function resumeConsumers() {
  return http.post<{ status: string }>('/admin/consumer/resume')
}

/** 查某消费组积压 */
export function getKafkaLag(group: string) {
  return http.get<KafkaLagRow[]>('/admin/kafka/lag', { group })
}
