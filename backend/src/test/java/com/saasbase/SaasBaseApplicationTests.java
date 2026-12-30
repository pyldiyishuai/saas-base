package com.saasbase;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;

import com.saasbase.support.CleanMigrateConfig;

/**
 * 上下文冒烟测试：与其它集成测试共用同一套注解，复用同一个 Spring 上下文（只 clean+migrate 一次）。
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(CleanMigrateConfig.class)
class SaasBaseApplicationTests {

    @Test
    void contextLoads() {
    }
}
