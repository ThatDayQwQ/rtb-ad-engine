package com.rtb.common;

import com.rtb.dto.LoginUser;

/**
 * 当前请求的登录上下文。
 *
 * <p>ThreadLocal 必须在 afterCompletion 里 remove —— Tomcat 线程会复用，
 * 不清就会把上一个请求的用户带到下一个请求，直接造成越权。
 */
public final class UserHolder {

    private static final ThreadLocal<LoginUser> HOLDER = new ThreadLocal<>();

    private UserHolder() {
    }

    public static void save(LoginUser user) {
        HOLDER.set(user);
    }

    public static LoginUser get() {
        return HOLDER.get();
    }

    public static void remove() {
        HOLDER.remove();
    }
}
