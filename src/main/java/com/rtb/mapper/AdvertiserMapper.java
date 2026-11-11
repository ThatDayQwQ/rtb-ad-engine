package com.rtb.mapper;

import com.rtb.entity.Advertiser;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

/**
 * 广告主账户 Mapper（B0 登录用）。
 *
 * <p>只提供一个查询：按手机号取账户。登录时<b>不自动注册</b> —— 手机号必须
 * 已存在于 {@code advertiser} 表，否则由 {@code AuthService} 返回 400。
 *
 * <p>SQL 里不过滤 status：返回完整行，把「账户被禁用」的提示口径留给调用方；
 * 查询条件保持最小，将来管理端也能复用。
 * {@code created_at} → {@code createdAt} 由全局
 * {@code mybatis.map-underscore-to-camel-case} 自动映射。
 */
@Mapper
public interface AdvertiserMapper {

    /** 按手机号查账户；uk_phone 保证最多一行，查不到返回 null */
    @Select("SELECT id, name, phone, password, status, created_at "
            + "FROM advertiser WHERE phone = #{phone}")
    Advertiser selectByPhone(@Param("phone") String phone);
}
