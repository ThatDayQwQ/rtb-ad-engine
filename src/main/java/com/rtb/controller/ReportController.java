package com.rtb.controller;

import com.rtb.common.ApiResponse;
import com.rtb.service.ReportService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * 报表查询接口（B1 大盘 / B2 竞价明细 / B3 账单）。
 *
 * <p>三个接口都要求登录（`/api/**` 不在拦截器白名单里），必须带
 * {@code authorization} header。
 *
 * <p>账户隔离：
 * <ul>
 *   <li>B1 / B3 —— advertiserId 由 {@code UserHolder} 会话决定，<b>不接受前端传</b>；</li>
 *   <li>B2 —— 平台工具页，看全量、不按账户过滤（失败明细 advertiser_id 为 NULL，
 *       按账户过滤会把「没投出去」的记录全丢掉）。</li>
 * </ul>
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class ReportController {

    private final ReportService reportService;

    /** B1 数据大盘：4 卡片 + 24h 趋势 + Top5（带 60s 空值缓存） */
    @GetMapping("/report/overview")
    public ApiResponse<Map<String, Object>> overview() {
        return ApiResponse.ok(reportService.overview());
    }

    /**
     * B2 竞价明细（游标翻页）。
     *
     * @param cursorBidAt 上一页最后一条的 bid_at；首屏不传
     * @param cursorId    上一页最后一条的 id；首屏不传
     * @param result      1 有广告 / 0 空广告；不传则不过滤
     */
    @GetMapping("/bid-details")
    public ApiResponse<Map<String, Object>> bidDetails(
            @RequestParam(required = false) String startAt,
            @RequestParam(required = false) String endAt,
            @RequestParam(required = false) Long adId,
            @RequestParam(required = false) String slotCode,
            @RequestParam(required = false) Integer result,
            @RequestParam(required = false) String cursorBidAt,
            @RequestParam(required = false) Long cursorId,
            @RequestParam(required = false) Integer pageSize) {
        return ApiResponse.ok(reportService.bidDetails(
                startAt, endAt, adId, slotCode, result, cursorBidAt, cursorId, pageSize));
    }

    /** B3 花费与账单：消耗汇总 + 计划预算消耗 + 扣费流水 */
    @GetMapping("/billing")
    public ApiResponse<Map<String, Object>> billing(
            @RequestParam(required = false) Integer pageSize) {
        return ApiResponse.ok(reportService.billing(pageSize));
    }
}
