package com.rtb.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * 登录会话对象：存进 Redis 的就是它的 JSON。
 *
 * <p>只有 3 个字段、整体读写，所以会话用 String 存 JSON 而不是 Redis Hash
 * —— 不需要按字段读写，也就省掉了手工 Map 映射。
 *
 * <p>{@code @NoArgsConstructor} 是 Jackson 反序列化所必需的。
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class LoginUser {

    /** 账户 ID，对应 ad.advertiser_id */
    private Integer id;

    private String name;

    private String phone;
}
