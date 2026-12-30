package com.saasbase.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 应用级配置（application.yml 的 app.*）。
 */
@ConfigurationProperties(prefix = "app")
public record AppProperties(Security security, Demo demo, Tenancy tenancy) {

    public record Security(String jwtSecret, long jwtTtlMinutes) {
    }

    public record Demo(boolean seedOnStartup, String smsCode) {
    }

    public record Tenancy(String baseDomain) {
    }
}
