package com.rtb.config;

import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * 注册登录拦截器（B0）。实现 {@link WebMvcConfigurer} 是扩展默认 MVC 配置，
 * 不覆盖 Spring Boot 的自动配置（没有 {@code @EnableWebMvc}）。
 *
 * <p>白名单四项：
 * <ul>
 *   <li>{@code /bid} —— 媒体侧竞价接口，系统对系统，不登录且不该被拦；</li>
 *   <li>{@code /admin/login} —— 登录接口自己；</li>
 *   <li>{@code /error} —— Spring Boot 错误转发路径，排除它避免异常时二次进入拦截器；</li>
 *   <li>{@code /actuator/health} —— 健康检查，Docker / CI 探活不带 token。</li>
 * </ul>
 * 其余路径（含 /admin/ad、/api/**、/actuator/**）全部要求登录。
 */
@Configuration
@RequiredArgsConstructor
public class WebMvcConfig implements WebMvcConfigurer {

    private final AuthInterceptor authInterceptor;

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(authInterceptor)
                .addPathPatterns("/**")
                .excludePathPatterns("/bid", "/admin/login", "/error", "/actuator/health");
    }
}
