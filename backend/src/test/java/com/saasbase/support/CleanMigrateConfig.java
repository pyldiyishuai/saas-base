package com.saasbase.support;

import org.springframework.boot.flyway.autoconfigure.FlywayMigrationStrategy;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;

/**
 * 测试专用：每次启动 Spring 上下文时先 Flyway clean 再 migrate，保证测试数据库从干净状态开始
 * （V1 建表 + RLS，V2 写入三个种子租户，然后 DemoSeeder 播种用户/预约/页面）。
 * 只连接 saas_base_test，绝不碰开发库 saas_base。
 */
@TestConfiguration(proxyBeanMethods = false)
public class CleanMigrateConfig {

    @Bean
    FlywayMigrationStrategy cleanThenMigrate() {
        return flyway -> {
            flyway.clean();
            flyway.migrate();
        };
    }
}
