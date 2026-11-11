package com.rtb.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rtb.common.UserHolder;
import com.rtb.dto.LoginUser;
import com.rtb.mapper.ReportMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ThreadLocalRandom;

/**
 * 报表查询编排（B1 大盘 / B2 竞价明细 / B3 账单）。
 *
 * <p><b>账户隔离</b>：B1/B3 的 advertiserId 一律从 {@link UserHolder} 取，
 * 不接受前端传；B2 是平台工具页，看全量、不按账户过滤。
 *
 * <p><b>空值缓存（讲义第 2 章的最小闭环）</b>：只加在大盘接口上。
 * 报表读多写少、前端会反复刷；不缓存的话「查不到数据」的请求（新账户 / 没跑过竞价）
 * 每次都打 DB，缓存等于没装。所以空结果也写缓存（{@code {}}），TTL 60s + 随机抖动。
 *
 * <p><b>为什么不做互斥锁 / 逻辑过期（击穿）</b>：击穿要「热点 key + 高并发 + 恰好过期」
 * 同时成立，本项目数十 QPS 没这个病理环境；且被击穿后重建的是走主键的轻量聚合，
 * 真并发几次也不会打挂 DB。互斥锁会引入自旋等待与锁正确性维护，为不存在的问题付成本。
 * 逻辑过期依赖静态线程池，与 M9「链路内不再有应用级线程池」直接冲突。
 */
@Slf4j
@Service
public class ReportService {

    /** 大盘缓存 key 前缀 */
    private static final String OVERVIEW_KEY_PREFIX = "cache:report:overview:";
    /** 缓存基础 TTL（秒）；实际再叠加 0~12s 随机，错开过期时间防雪崩 */
    private static final long OVERVIEW_TTL_SEC = 60;
    /** 趋势最多返回的小时数（24 小时窗口） */
    private static final int TREND_HOURS = 24;
    /** Top 计划条数 */
    private static final int TOP_N = 5;
    /** 明细 / 流水单页上限 */
    private static final int MAX_PAGE_SIZE = 200;

    private final ReportMapper reportMapper;
    private final StringRedisTemplate redis;
    private final ObjectMapper objectMapper;

    public ReportService(ReportMapper reportMapper,
                         StringRedisTemplate redis,
                         ObjectMapper objectMapper) {
        this.reportMapper = reportMapper;
        this.redis = redis;
        this.objectMapper = objectMapper;
    }

    // =====================================================================
    // B1 大盘
    // =====================================================================

    /**
     * 数据大盘：4 张卡片 + 24 小时趋势 + Top5。
     *
     * <p>缓存口径（判定顺序最容易写错）：
     * <ul>
     *   <li>{@code json == null} → 真未命中，才查库；</li>
     *   <li>{@code json != null} → 直接返回，哪怕它是空值缓存 {@code {}}。</li>
     * </ul>
     */
    public Map<String, Object> overview() {
        Integer advId = currentAdvertiserId();
        String key = OVERVIEW_KEY_PREFIX + advId;

        String cached = redis.opsForValue().get(key);
        if (cached != null) {                          // != null 即命中（含空值缓存）
            try {
                return objectMapper.readValue(cached, new TypeReference<Map<String, Object>>() {
                });
            } catch (Exception e) {
                // 缓存内容损坏：当未命中处理，重查一次
                log.warn("大盘缓存反序列化失败，忽略缓存: {}", e.getMessage());
            }
        }

        Map<String, Object> data = buildOverview(advId);

        try {
            redis.opsForValue().set(key, objectMapper.writeValueAsString(data),
                    OVERVIEW_TTL_SEC + ThreadLocalRandom.current().nextInt(0, 13),
                    java.util.concurrent.TimeUnit.SECONDS);
        } catch (Exception e) {
            // 写缓存失败不影响返回
            log.warn("大盘缓存写入失败（忽略）: {}", e.getMessage());
        }
        return data;
    }

    private Map<String, Object> buildOverview(Integer advId) {
        List<Long> adIds = reportMapper.selectAdIdsByAdvertiser(advId);
        Map<String, Object> out = new LinkedHashMap<>();

        // 空账户：直接返回空结构（这个结果也会被缓存，避免反复打库）
        if (adIds == null || adIds.isEmpty()) {
            out.put("cards", Map.of("spend", 0, "impressions", 0));
            out.put("trend", List.of());
            out.put("topPlans", List.of());
            return out;
        }

        Map<String, Object> sum = reportMapper.sumStatByAdIds(adIds);
        out.put("cards", sum == null ? Map.of("spend", 0, "impressions", 0) : sum);
        out.put("trend", tailHours(reportMapper.selectHourlyTrend(adIds), TREND_HOURS));
        out.put("topPlans", reportMapper.selectTopSpend(adIds, TOP_N));
        return out;
    }

    /** 趋势只取最近 N 个小时（SQL 已按 stat_hour 升序，取尾部即可） */
    private List<Map<String, Object>> tailHours(List<Map<String, Object>> all, int n) {
        if (all == null || all.size() <= n) {
            return all == null ? List.of() : all;
        }
        return new ArrayList<>(all.subList(all.size() - n, all.size()));
    }

    // =====================================================================
    // B2 竞价明细（平台工具页 · 全量）
    // =====================================================================

    /**
     * 竞价明细分页（游标翻页）。游标 = 上一页最后一条的 {@code (bidAt, id)}。
     *
     * @return {@code { list, nextCursor }}；nextCursor 为 null 表示没有更多
     */
    public Map<String, Object> bidDetails(String startAt, String endAt, Long adId,
                                          String slotCode, Integer result,
                                          String cursorBidAt, Long cursorId,
                                          Integer pageSize) {
        int limit = normalizePageSize(pageSize);
        // 多取一条用于判断是否还有下一页
        List<Map<String, Object>> rows = reportMapper.selectBidLogs(
                startAt, endAt, adId, slotCode, result, cursorBidAt, cursorId, limit + 1);

        Map<String, Object> out = new LinkedHashMap<>();
        boolean hasMore = rows != null && rows.size() > limit;
        List<Map<String, Object>> page = hasMore ? new ArrayList<>(rows.subList(0, limit))
                : (rows == null ? List.of() : rows);
        out.put("list", page);

        if (hasMore && !page.isEmpty()) {
            Map<String, Object> last = page.get(page.size() - 1);
            Map<String, Object> cursor = new LinkedHashMap<>();
            cursor.put("bidAt", last.get("bid_at"));
            cursor.put("id", last.get("id"));
            out.put("nextCursor", cursor);
        } else {
            out.put("nextCursor", null);
        }
        return out;
    }

    // =====================================================================
    // B3 账单
    // =====================================================================

    /**
     * 花费与账单：消耗汇总 + 计划预算消耗 + 扣费流水。
     */
    public Map<String, Object> billing(Integer pageSize) {
        Integer advId = currentAdvertiserId();
        List<Long> adIds = reportMapper.selectAdIdsByAdvertiser(advId);
        int limit = normalizePageSize(pageSize);

        Map<String, Object> out = new LinkedHashMap<>();
        if (adIds == null || adIds.isEmpty()) {
            out.put("summary", Map.of("spend", 0, "impressions", 0));
            out.put("plans", List.of());
            out.put("flows", List.of());
            return out;
        }

        Map<String, Object> sum = reportMapper.sumStatByAdIds(adIds);
        out.put("summary", sum == null ? Map.of("spend", 0, "impressions", 0) : sum);
        out.put("plans", reportMapper.selectAdSpendDetail(adIds));
        out.put("flows", convertBillingEvents(reportMapper.selectBillingEvents(advId, limit)));
        return out;
    }

    /** billing_event.ts 是 BIGINT 毫秒，转成可读时间供前端直接展示 */
    private List<Map<String, Object>> convertBillingEvents(List<Map<String, Object>> rows) {
        if (rows == null) {
            return List.of();
        }
        List<Map<String, Object>> out = new ArrayList<>(rows.size());
        for (Map<String, Object> r : rows) {
            Map<String, Object> m = new LinkedHashMap<>(r);
            Object ts = r.get("ts");
            if (ts instanceof Number) {
                long millis = ((Number) ts).longValue();
                m.put("tsText", java.time.LocalDateTime.ofInstant(
                        java.time.Instant.ofEpochMilli(millis), ZoneId.systemDefault()).toString());
            }
            out.add(m);
        }
        return out;
    }

    // =====================================================================
    // 辅助
    // =====================================================================

    private Integer currentAdvertiserId() {
        LoginUser user = UserHolder.get();
        if (user == null) {
            // 正常由拦截器保证；这里仅作防御
            throw com.rtb.common.BizException.unauthorized();
        }
        return user.getId();
    }

    private int normalizePageSize(Integer pageSize) {
        if (pageSize == null || pageSize < 1) {
            return 20;
        }
        return Math.min(pageSize, MAX_PAGE_SIZE);
    }

    /** 供调试：当天 0 点毫秒值（当前未用，保留给将来的「今日」口径） */
    @SuppressWarnings("unused")
    private long todayStartMillis() {
        return LocalDate.now().atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli();
    }
}
