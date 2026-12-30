package com.saasbase.platform;

import java.util.Map;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 平台级接口（无需租户上下文，裸 localhost 导览页调用）。
 * 仅演示环境使用；生产基座里应删除或移到独立鉴权的平台管理后台。
 */
@RestController
@RequestMapping("/api/platform")
public class PlatformController {

    private final PlatformService platformService;

    public PlatformController(PlatformService platformService) {
        this.platformService = platformService;
    }

    @GetMapping("/demo-info")
    public Map<String, Object> demoInfo() {
        return platformService.demoInfo();
    }
}
