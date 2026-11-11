package com.rtb.controller;

import com.rtb.common.ApiResponse;
import com.rtb.service.AuthService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * 登录接口（B0）。本次唯一的对外新增接口：{@code POST /admin/login}。
 *
 * <p>用 {@code @RequestParam} 而不是 JSON DTO：演示项目不为此多建一个类；
 * 参数缺失由 {@code GlobalExceptionHandler} 的
 * {@code MissingServletRequestParameterException} 分支统一返回 400。
 *
 * <p>响应里直接带上账户信息，因此不需要另开 {@code /admin/me}。
 */
@RestController
@RequestMapping("/admin")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    @PostMapping("/login")
    public ApiResponse<Map<String, Object>> login(@RequestParam String phone,
                                                  @RequestParam String password) {
        return ApiResponse.ok(authService.login(phone, password));
    }
}
