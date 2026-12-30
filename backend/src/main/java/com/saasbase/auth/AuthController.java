package com.saasbase.auth;

import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.saasbase.auth.AuthDtos.AuthResponse;
import com.saasbase.auth.AuthDtos.LoginRequest;
import com.saasbase.auth.AuthDtos.RegisterRequest;
import com.saasbase.auth.AuthDtos.SendCodeRequest;
import com.saasbase.tenancy.TenantContext;
import jakarta.servlet.http.HttpServletRequest;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    public AuthResponse login(HttpServletRequest request, @RequestBody LoginRequest body) {
        return authService.login(TenantContext.require(request), body);
    }

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(HttpServletRequest request, @RequestBody RegisterRequest body) {
        AuthResponse res = authService.register(TenantContext.require(request), body);
        return ResponseEntity.status(201).body(res);
    }

    @PostMapping("/send-code")
    public Map<String, Object> sendCode(HttpServletRequest request, @RequestBody SendCodeRequest body) {
        return authService.sendCode(TenantContext.require(request), body);
    }
}
