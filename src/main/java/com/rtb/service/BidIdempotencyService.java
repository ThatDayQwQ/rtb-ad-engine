package com.rtb.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rtb.dto.BidRequest;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.HexFormat;

/**
 * 竞价请求级幂等守卫。
 *
 * <p><b>为什么放在 Controller 层而不是 BidService</b>：幂等是「传输层语义」（调用方重试 / 网络重放），
 * 不是竞价业务逻辑。放在入口可以用一个独立组件实现，{@code BidService}、预算 Lua、三个 consumer
 * 一行都不用改 —— 这是不破坏主链路铁律的唯一位置。
 *
 * <p><b>状态机</b>（key = {@code idem:bid:{requestId}}，value 两段式）：
 * <pre>
 *   SET NX "P|{payloadHash}" EX 60s    ← 抢占，P = Processing
 *        ├─ 抢到  → 正常竞价 → 覆盖为 "R|{hash}|{resultJson}" EX 300s
 *        └─ 没抢到 → GET
 *              ├─ R|hash|json → 命中，直接返回缓存结果（不扣费）
 *              ├─ P|hash      → 处理中，调用方可短轮询
 *              └─ hash 不一致 → 拒绝（幂等键被复用于不同报文）
 * </pre>
 *
 * <p><b>为什么 value 里要带 payloadHash</b>：防止同一个 requestId 被用于不同报文。
 * 只按 key 去重的话，A 请求的结果会被回放给 B 请求，那是比重复扣费更严重的正确性问题。
 *
 * <p><b>为什么用 SET NX 而不是「先 GET 再 SET」</b>：SET NX 本身原子，天然处理并发；
 * 先读后写存在竞态窗口，两个并发都会认为自己是首次。
 *
 * <p><b>失败降级</b>：Redis 异常时返回 {@link Outcome#DEGRADED}，调用方按无幂等放行。
 * 幂等是增强而不是依赖 —— Redis 抖一下就拒绝竞价，比重复扣费危害更大。
 */
@Slf4j
@Service
public class BidIdempotencyService {

    /** key 前缀：idem:bid:{requestId} */
    public static final String KEY_PREFIX = "idem:bid:";

    private static final String FLAG_PROCESSING = "P";
    private static final String FLAG_RESULT = "R";
    private static final String SEP = "|";

    private final StringRedisTemplate redis;
    private final ObjectMapper objectMapper;

    /** 总开关：关掉后行为完全退回改造前（便于对比压测） */
    @Value("${rtb.idempotency.enabled:true}")
    private boolean enabled;

    /** 处理中占位 TTL（秒）：进程崩溃后最多占用这么久，随后自动释放可重试 */
    @Value("${rtb.idempotency.processing-ttl-seconds:60}")
    private long processingTtlSec;

    /** 已完成结果 TTL（秒）：调用方重试窗口 */
    @Value("${rtb.idempotency.result-ttl-seconds:300}")
    private long resultTtlSec;

    public BidIdempotencyService(StringRedisTemplate redis, ObjectMapper objectMapper) {
        this.redis = redis;
        this.objectMapper = objectMapper;
    }

    /** 幂等判定结果 */
    public enum Outcome {
        /** 抢到占位，本请求是首次，应正常竞价 */
        BEGIN,
        /** 已有完整结果，直接回放 */
        HIT,
        /** 相同请求正在处理中 */
        IN_FLIGHT,
        /** 同一个 key 被用于不同报文 */
        MISMATCH,
        /** 幂等组件不可用或未启用，按无幂等放行 */
        DEGRADED
    }

    /**
     * 尝试占位。
     *
     * @param requestId   客户端幂等键
     * @param payloadHash 本次报文的指纹
     */
    public Outcome tryBegin(String requestId, String payloadHash) {
        if (!enabled) {
            return Outcome.DEGRADED;
        }
        String key = key(requestId);
        try {
            Boolean ok = redis.opsForValue().setIfAbsent(
                    key, FLAG_PROCESSING + SEP + payloadHash, Duration.ofSeconds(processingTtlSec));
            if (Boolean.TRUE.equals(ok)) {
                return Outcome.BEGIN;
            }

            String v = redis.opsForValue().get(key);
            if (v == null) {
                // 占位刚好过期：再抢一次
                Boolean retry = redis.opsForValue().setIfAbsent(
                        key, FLAG_PROCESSING + SEP + payloadHash, Duration.ofSeconds(processingTtlSec));
                return Boolean.TRUE.equals(retry) ? Outcome.BEGIN : Outcome.IN_FLIGHT;
            }

            String[] parts = v.split("\\" + SEP, 3);
            String flag = parts[0];
            String storedHash = parts.length > 1 ? parts[1] : "";
            if (!payloadHash.equals(storedHash)) {
                return Outcome.MISMATCH;
            }
            return FLAG_RESULT.equals(flag) ? Outcome.HIT : Outcome.IN_FLIGHT;
        } catch (Exception e) {
            log.warn("幂等判定失败（降级为无幂等放行）requestId={}: {}", requestId, e.getMessage());
            return Outcome.DEGRADED;
        }
    }

    /** 读取已完成的结果；未完成或读取失败返回 null */
    public BidRequest.Result getResult(String requestId) {
        try {
            String v = redis.opsForValue().get(key(requestId));
            if (v == null) {
                return null;
            }
            String[] parts = v.split("\\" + SEP, 3);
            if (parts.length < 3 || !FLAG_RESULT.equals(parts[0])) {
                return null;
            }
            return objectMapper.readValue(parts[2], BidRequest.Result.class);
        } catch (Exception e) {
            log.warn("读取幂等结果失败 requestId={}: {}", requestId, e.getMessage());
            return null;
        }
    }

    /**
     * 短轮询等待首次请求完成（用于「重复请求撞上处理中」的场景，避免直接 409）。
     *
     * @param maxWaitMs 最长等待毫秒
     * @return 拿到结果返回结果，超时返回 null
     */
    public BidRequest.Result awaitResult(String requestId, long maxWaitMs) {
        long deadline = System.currentTimeMillis() + maxWaitMs;
        while (System.currentTimeMillis() < deadline) {
            BidRequest.Result r = getResult(requestId);
            if (r != null) {
                return r;
            }
            try {
                Thread.sleep(20);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return null;
            }
        }
        return null;
    }

    /** 首次请求完成：把占位覆盖成完整结果 */
    public void complete(String requestId, String payloadHash, BidRequest.Result result) {
        if (!enabled) {
            return;
        }
        try {
            String json = objectMapper.writeValueAsString(result);
            redis.opsForValue().set(key(requestId),
                    FLAG_RESULT + SEP + payloadHash + SEP + json,
                    Duration.ofSeconds(resultTtlSec));
        } catch (Exception e) {
            // 写缓存失败不影响本次返回；最坏情况是调用方重试时再扣一次
            log.warn("写入幂等结果失败 requestId={}: {}", requestId, e.getMessage());
        }
    }

    /** 首次请求失败：释放占位，允许调用方立即重试 */
    public void release(String requestId) {
        if (!enabled) {
            return;
        }
        try {
            redis.delete(key(requestId));
        } catch (Exception e) {
            log.warn("释放幂等占位失败 requestId={}: {}", requestId, e.getMessage());
        }
    }

    /**
     * 报文指纹：对参与竞价语义的字段做规范化后 SHA-256，取前 16 位十六进制。
     * 只用于「同 key 报文是否一致」的校验，不承担安全职责。
     */
    public String fingerprint(BidRequest req) {
        String canonical = String.join("\u0001",
                nz(req.getSlotCode()), nz(req.getRegion()),
                nz(String.valueOf(req.getAge())), nz(String.valueOf(req.getGender())),
                nz(req.getAgeBucket()), nz(req.getInterests()), nz(req.getCategoryCode()));
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] d = md.digest(canonical.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(d).substring(0, 16);
        } catch (Exception e) {
            return Integer.toHexString(canonical.hashCode());
        }
    }

    private static String nz(String s) {
        return s == null ? "" : s;
    }

    private String key(String requestId) {
        return KEY_PREFIX + requestId;
    }
}
