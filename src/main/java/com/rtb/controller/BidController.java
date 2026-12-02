package com.rtb.controller;

import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.rtb.common.ApiResponse;
import com.rtb.common.BizException;
import com.rtb.dto.BidRequest;
import com.rtb.service.BidIdempotencyService;
import com.rtb.service.BidService;

/**
 * 竞价接口。
 *
 * <p>路径刻意保持与简历/演示手册一致：{@code POST /bid}。
 *
 * <p>入参经 {@code @Valid} 校验（缺失 / 越界由 {@code GlobalExceptionHandler} 统一返回 400）；
 * 响应统一封装为 {@link ApiResponse}。{@code wallMs} 为接口整体墙钟耗时（含序列化与网络写出），
 * 与埋点里的 {@code cost.total}（链路内部累计）区分开。
 *
 * <p><b>请求级幂等（可选）</b>：报文带 {@code requestId} 时走 {@link BidIdempotencyService}，
 * 首次正常竞价，重复提交回放首次结果（响应头 {@code X-Idempotent-Replay: true}）。
 * 不带 {@code requestId} 时行为与改造前完全一致。
 * 幂等判定放在 Controller 层，{@code BidService} 与预算扣减链路一行未改。
 */
@RestController
@RequiredArgsConstructor
public class BidController {

    private final BidService bidService;
    private final BidIdempotencyService idempotency;

    @PostMapping("/bid")
    public ApiResponse<BidRequest.Result> bid(@Valid @RequestBody BidRequest req,
                                              HttpServletResponse response) {
        long t0 = System.nanoTime();

        String requestId = req.getRequestId();
        // 未传幂等键：保持旧行为（服务端 UUID，无幂等保证）
        if (requestId == null || requestId.isBlank()) {
            return finish(bidService.bid(req), t0, response, false);
        }

        String payloadHash = idempotency.fingerprint(req);
        BidIdempotencyService.Outcome outcome = idempotency.tryBegin(requestId, payloadHash);

        switch (outcome) {
            case DEGRADED:
                // 幂等组件不可用：可用性优先，按无幂等放行
                return finish(bidService.bid(req), t0, response, false);

            case HIT: {
                BidRequest.Result cached = idempotency.getResult(requestId);
                if (cached != null) {
                    return finish(cached, t0, response, true);
                }
                // 结果读取失败（极端情况）：放行，宁可重复扣也不拒绝请求
                return finish(bidService.bid(req), t0, response, false);
            }

            case MISMATCH:
                throw BizException.conflict("幂等键已被不同请求使用，请更换 requestId");

            case IN_FLIGHT: {
                // 首次请求还在处理：短轮询等它出结果，避免直接 409
                BidRequest.Result cached = idempotency.awaitResult(requestId, 200);
                if (cached != null) {
                    return finish(cached, t0, response, true);
                }
                throw BizException.conflict("相同请求正在处理中，请勿重复提交");
            }

            case BEGIN:
            default:
                try {
                    BidRequest.Result result = bidService.bid(req);
                    idempotency.complete(requestId, payloadHash, result);
                    return finish(result, t0, response, false);
                } catch (RuntimeException e) {
                    // 首次失败：释放占位，允许调用方立即重试
                    idempotency.release(requestId);
                    throw e;
                }
        }
    }

    /** 统一装配响应：wallMs + 幂等回放标记 */
    private ApiResponse<BidRequest.Result> finish(BidRequest.Result result, long t0,
                                                  HttpServletResponse response, boolean replay) {
        long wall = (System.nanoTime() - t0) / 1_000_000;
        ApiResponse<BidRequest.Result> resp = ApiResponse.ok(result);
        resp.setWallMs((int) wall);
        if (replay) {
            response.setHeader("X-Idempotent-Replay", "true");
        }
        return resp;
    }
}
