package com.rtb.config;

import com.rtb.common.BizException;
import com.rtb.common.UserHolder;
import com.rtb.dto.LoginUser;
import com.rtb.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * 单拦截器（B0）。
 *
 * <p>黑马点评拆成 RefreshToken + Login 两个，是为了「公开接口也要给带 token 的请求续期」。
 * RTB 唯一的公开接口 {@code /bid} 是系统对系统调用、根本不带用户 token，续期对它没有意义，
 * 所以一个拦截器 + 白名单就够：preHandle 判 401，afterCompletion 清 ThreadLocal。
 *
 * <p>401 抛 {@link BizException}，交给已有的 {@code GlobalExceptionHandler} 统一转成
 * {@code ApiResponse}（HTTP 状态与 body.code 一致），不自己写 response。
 */
@Component
@RequiredArgsConstructor
public class AuthInterceptor implements HandlerInterceptor {

    private final AuthService authService;

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        // 防御：Tomcat 线程复用，先清一次残留
        // （preHandle 抛异常时 afterCompletion 不一定会被调用，清两次才稳）
        UserHolder.remove();

        String token = request.getHeader("authorization");
        if (token == null || token.isBlank()) {
            throw BizException.unauthorized();
        }
        LoginUser user = authService.resolve(token);
        if (user == null) {
            throw BizException.unauthorized();
        }
        UserHolder.save(user);
        return true;
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response,
                                Object handler, Exception ex) {
        UserHolder.remove();
    }
}
