package com.saasbase.common;

import java.util.Map;

import org.springframework.boot.webmvc.error.ErrorController;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import jakarta.servlet.RequestDispatcher;
import jakarta.servlet.http.HttpServletRequest;

/**
 * 兜底错误页：容器级错误（未进入 @RestControllerAdvice 的 404/405/500 等）也统一成 {"error": "..."}。
 * 只对 /api/** 生效语义（保留原状态码）；其余路径原样转发状态码，由前端/资源处理决定内容。
 */
@RestController
public class ApiErrorController implements ErrorController {

    @RequestMapping("/error")
    public ResponseEntity<Map<String, Object>> error(HttpServletRequest request) {
        Object attr = request.getAttribute(RequestDispatcher.ERROR_STATUS_CODE);
        int status = attr instanceof Integer i ? i : 500;
        String message = switch (status) {
            case 400 -> "请求格式不正确";
            case 401 -> "未登录或凭证无效";
            case 403 -> "无权访问";
            case 404 -> "资源不存在";
            case 405 -> "请求方法不被支持";
            default -> status >= 500 ? "服务器内部错误" : "请求失败";
        };
        return ResponseEntity.status(status).body(Map.of("error", message));
    }
}
