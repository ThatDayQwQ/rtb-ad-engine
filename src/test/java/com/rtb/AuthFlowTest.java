package com.rtb;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * 登录 + 归属校验端到端集成测试（B0）。
 *
 * <p>依赖真实 MySQL / Redis（本地 docker-compose 的 rtb2-mysql / rtb2-redis）。
 * 依赖 seed-demo.sql 的两个演示账户：
 * <ul>
 *   <li>id=1 星野电商 13800000001 / 123456</li>
 *   <li>id=2 明德数科 13900000002 / 123456</li>
 * </ul>
 * 以及 seed 出的 200 条广告（advertiser_id = (n MOD 50) + 1）。
 *
 * <p>覆盖四条主线：无 token → 401；登录成功拿 token；列表只看自己；A 改 B → 403。
 */
@SpringBootTest
@AutoConfigureMockMvc
class AuthFlowTest {

    /** seed 账户 1 的手机号 / 密码 */
    private static final String PHONE_1 = "13800000001";
    /** seed 账户 2 的手机号 / 密码 */
    private static final String PHONE_2 = "13900000002";
    private static final String PWD = "123456";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    /** 调登录接口拿 token */
    private String login(String phone) throws Exception {
        MvcResult r = mockMvc.perform(
                        org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                                .post("/admin/login")
                                .param("phone", phone)
                                .param("password", PWD))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andReturn();
        JsonNode body = objectMapper.readTree(r.getResponse().getContentAsString());
        String token = body.path("data").path("token").asText();
        assertNotNull(token, "登录应返回 token");
        assertTrue(token.length() > 0, "token 不应为空");
        return token;
    }

    /** 1) 无 token 访问后台接口 → 401 */
    @Test
    void noToken_returns401() throws Exception {
        mockMvc.perform(get("/admin/ad"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value(401));
    }

    /** 2) 错误密码 → 400 */
    @Test
    void wrongPassword_returns400() throws Exception {
        mockMvc.perform(
                        org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                                .post("/admin/login")
                                .param("phone", PHONE_1)
                                .param("password", "wrong-pwd"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(400));
    }

    /** 3) 列表隔离：账户 1 只看到自己的计划，URL 传 advertiserId 也不生效 */
    @Test
    void list_onlySeesOwnPlans_and_urlParamIgnored() throws Exception {
        String token1 = login(PHONE_1);

        // 正常取列表：应全是 advertiserId=1 的行
        MvcResult r = mockMvc.perform(get("/admin/ad")
                        .header("authorization", token1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andReturn();
        JsonNode data = objectMapper.readTree(r.getResponse().getContentAsString()).path("data");
        long total = data.path("total").asLong();
        assertTrue(total > 0, "账户 1 应有计划（seed 保证有 4 条）");
        for (JsonNode row : data.path("list")) {
            assertEquals(1, row.path("advertiserId").asInt(), "列表只能包含本人计划");
        }

        // 试图用 URL 参数看别人：会话值覆盖，total 不变
        MvcResult r2 = mockMvc.perform(get("/admin/ad")
                        .param("advertiserId", "2")
                        .header("authorization", token1))
                .andExpect(status().isOk())
                .andReturn();
        long total2 = objectMapper.readTree(r2.getResponse().getContentAsString())
                .path("data").path("total").asLong();
        assertEquals(total, total2, "URL 上的 advertiserId 应被会话值覆盖");
    }

    /** 4) 越权：账户 1 改账户 2 的计划 → 403；改自己的 → 200 */
    @Test
    void crossAccountEdit_forbidden() throws Exception {
        String token1 = login(PHONE_1);
        String token2 = login(PHONE_2);

        // 找出各自的一条计划 id（通过列表接口，避免硬编码 seed 口径）
        long ad1 = firstAdId(token1);
        long ad2 = firstAdId(token2);
        assertTrue(ad1 != ad2, "两个账户的计划 id 不应相同");

        // 账户 1 改自己的 → 200（status=1 幂等，不改数据）
        mockMvc.perform(put("/admin/ad/" + ad1 + "/status")
                        .param("status", "1")
                        .header("authorization", token1))
                .andExpect(status().isOk());

        // 账户 1 改账户 2 的 → 403
        mockMvc.perform(put("/admin/ad/" + ad2 + "/status")
                        .param("status", "1")
                        .header("authorization", token1))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value(403));

        // 账户 2 读账户 1 的详情 → 403
        mockMvc.perform(get("/admin/ad/" + ad1)
                        .header("authorization", token2))
                .andExpect(status().isForbidden());
    }

    /** 3) /bid 不需要登录（白名单），无 token 也 200 */
    @Test
    void bid_whitelisted_noTokenOk() throws Exception {
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .post("/bid")
                        .contentType("application/json")
                        .content("{\"slotCode\":\"slot-01\",\"region\":\"110000\",\"age\":28,"
                                + "\"gender\":1,\"categoryCode\":\"travel\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0));
    }

    /** 4) 报表接口也要求登录 */
    @Test
    void report_requiresLogin() throws Exception {
        mockMvc.perform(get("/api/report/overview"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/bid-details"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/billing"))
                .andExpect(status().isUnauthorized());
    }

    /** 取该 token 名下第一条计划的 id */
    private long firstAdId(String token) throws Exception {
        MvcResult r = mockMvc.perform(get("/admin/ad")
                        .header("authorization", token))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode list = objectMapper.readTree(r.getResponse().getContentAsString())
                .path("data").path("list");
        assertTrue(list.size() > 0, "该账户应有至少一条计划");
        return list.get(0).path("id").asLong();
    }
}
