package com.rtb.entity;

import lombok.Data;

import java.time.LocalDateTime;

/**
 * 广告主账户（B0 登录与归属校验用）。
 *
 * <p>id 与 {@code ad.advertiser_id} 对应：一个账户可以有多条广告计划。
 * 归属校验时比对的是「库里那行 ad.advertiser_id」与会话里的账户 id，
 * 而不是请求体自报的值。
 *
 * <p><b>password 是演示用明文</b>：本项目只到「登录 + 越权封堵」，
 * 不引 security / BCrypt，密码直接比对即可。生产应换 BCrypt 加盐存储。
 */
@Data
public class Advertiser {

    /** 账户 ID，对应 ad.advertiser_id */
    private Integer id;

    /** 账户名称 */
    private String name;

    /** 登录手机号，uk_phone 唯一 */
    private String phone;

    /** 演示用明文密码；生产应 BCrypt 加盐 */
    private String password;

    /** 1 正常 / 2 禁用 */
    private Integer status;

    private LocalDateTime createdAt;
}
