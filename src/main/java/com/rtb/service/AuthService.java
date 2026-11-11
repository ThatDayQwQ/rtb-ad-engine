package com.rtb.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rtb.common.BizException;
import com.rtb.dto.LoginUser;
import com.rtb.entity.Advertiser;
import com.rtb.mapper.AdvertiserMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

/**
 * 登录与会话（B0）。
 *
 * <p>演示用「手机号 + 密码」：不自动注册、不引 security / BCrypt，密码明文比对。
 * token = UUID 去横线，会话以 JSON String 存 Redis（不是 Hash）。
 *
 * <p>会话的读写都收敛在这里，拦截器只调 {@link #resolve(String)}，
 * 避免 key 前缀 / 序列化 / TTL 在两处重复。
 */
@Service
public class AuthService {

    /** 会话 key 前缀；过期靠 Redis TTL，不额外维护黑名单 */
    public static final String TOKEN_KEY_PREFIX = "login:token:";

    private final AdvertiserMapper advertiserMapper;
    private final StringRedisTemplate redis;
    private final ObjectMapper objectMapper;

    /** 会话时长（分钟）；带默认值，因此不需要改 application.yml */
    @Value("${rtb.login.ttl-minutes:30}")
    private long ttlMinutes;

    public AuthService(AdvertiserMapper advertiserMapper,
                       StringRedisTemplate redis,
                       ObjectMapper objectMapper) {
        this.advertiserMapper = advertiserMapper;
        this.redis = redis;
        this.objectMapper = objectMapper;
    }

    /**
     * 登录：校验账户 → 发 token → 写会话。
     *
     * @return token + 账户信息（随登录响应一次返回，因此不另开 /admin/me）
     */
    public Map<String, Object> login(String phone, String password) {
        Advertiser adv = advertiserMapper.selectByPhone(phone);
        if (adv == null) {
            throw BizException.badRequest("手机号未注册");
        }
        if (adv.getStatus() == null || adv.getStatus() != 1) {
            throw BizException.badRequest("账户已禁用");
        }
        if (!password.equals(adv.getPassword())) {
            throw BizException.badRequest("手机号或密码错误");
        }

        String token = UUID.randomUUID().toString().replace("-", "");
        LoginUser user = new LoginUser(adv.getId(), adv.getName(), adv.getPhone());
        try {
            redis.opsForValue().set(TOKEN_KEY_PREFIX + token,
                    objectMapper.writeValueAsString(user), ttlMinutes, TimeUnit.MINUTES);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("会话序列化失败", e);
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("token", token);
        out.put("id", adv.getId());
        out.put("name", adv.getName());
        out.put("phone", adv.getPhone());
        return out;
    }

    /**
     * 解析 token：查会话 → 反序列化 → 续期。
     *
     * @return 会话对象；token 缺失 / 会话过期 / 内容损坏一律返回 null（上层转 401）
     */
    public LoginUser resolve(String token) {
        String json = redis.opsForValue().get(TOKEN_KEY_PREFIX + token);
        if (json == null || json.isBlank()) {
            return null;
        }
        try {
            LoginUser user = objectMapper.readValue(json, LoginUser.class);
            redis.expire(TOKEN_KEY_PREFIX + token, ttlMinutes, TimeUnit.MINUTES);
            return user;
        } catch (JsonProcessingException e) {
            return null;
        }
    }
}
