package com.rtb.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;
import java.util.Map;

/**
 * 报表只读查询 Mapper（B1 大盘 / B2 竞价明细 / B3 账单）。
 *
 * <p><b>只读</b>：这一组 SQL 全部是 SELECT，不参与竞价、不写库，因此不影响
 * {@code findCandidates} 的执行计划，也不改变 M1 baseline 的结论。
 *
 * <p><b>为什么按账户聚合要先拿 id 列表</b>：{@code bid_stat_hourly} 的主键是
 * {@code (stat_hour, ad_id)}，<b>没有 advertiser_id 列</b>，无法直接按账户过滤。
 * 解法是先 {@code SELECT id FROM ad WHERE advertiser_id = ?}（走 idx_adv 索引），
 * 再用 {@code ad_id IN (...)} 去聚合 —— 不改表、不改 consumer、不加字段。
 * 这是本组 SQL 与 {@link AdMapper#selectPage} 最重要的口径差异。
 *
 * <p><b>ID 列表为空时不查询</b>：SQL 里 {@code ad_id IN ()} 是非法语法，
 * 所以调用方（ReportService）必须先判空，空账户直接返回空结果。
 */
@Mapper
public interface ReportMapper {

    /** 某账户名下全部广告 id；空账户返回空 list（调用方据此跳过聚合） */
    List<Long> selectAdIdsByAdvertiser(@Param("advertiserId") Integer advertiserId);

    /** 某账户在给定广告集合上的消耗汇总：spend 合计 + impressions 合计 */
    Map<String, Object> sumStatByAdIds(@Param("adIds") List<Long> adIds);

    /** 某账户的分钟级/小时级消耗趋势，按 stat_hour 升序（字符串字典序 = 时间序） */
    List<Map<String, Object>> selectHourlyTrend(@Param("adIds") List<Long> adIds);

    /** 某账户消耗 Top N 计划：JOIN ad 取 title，按 spend 降序 */
    List<Map<String, Object>> selectTopSpend(@Param("adIds") List<Long> adIds,
                                             @Param("limit") int limit);

    /**
     * 竞价明细分页（游标翻页，不用 OFFSET）。
     *
     * <p>排序键是 {@code (bid_at, id)} 降序；游标条件是
     * {@code (bid_at, id) < (cursorBidAt, cursorId)}，命中 {@code uk_request} 之外
     * 由 M8 补的索引。首屏不传游标时为 {@code null}，SQL 里用 {@code <if>} 跳过条件。
     */
    List<Map<String, Object>> selectBidLogs(@Param("startAt") String startAt,
                                            @Param("endAt") String endAt,
                                            @Param("adId") Long adId,
                                            @Param("slotCode") String slotCode,
                                            @Param("result") Integer result,
                                            @Param("cursorBidAt") String cursorBidAt,
                                            @Param("cursorId") Long cursorId,
                                            @Param("limit") int limit);

    /** 某账户的计费流水（billing_event），按 ts 降序，游标翻页 */
    List<Map<String, Object>> selectBillingEvents(@Param("advertiserId") Integer advertiserId,
                                                  @Param("limit") int limit);

    /** 某账户在给定广告集合上的按计划消耗明细，用于账单页「计划预算与消耗」 */
    List<Map<String, Object>> selectAdSpendDetail(@Param("adIds") List<Long> adIds);
}
