package com.saasbase.platform;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;

import com.saasbase.config.AppProperties;
import com.saasbase.seed.DemoSeedData;
import com.saasbase.seed.DemoSeedData.SeedUser;
import com.saasbase.tenancy.Tenant;
import com.saasbase.tenancy.TenantDirectory;

/**
 * 平台导览页的数据（演示用）：列出全部租户、品牌配置、演示账号与种子预约。
 * 这是唯一可以"跨租户读元信息"的地方，而且只读 tenants 目录 + 静态演示表，不碰 RLS 保护的业务表。
 */
@Service
public class PlatformService {

    private final TenantDirectory tenants;
    private final AppProperties props;

    public PlatformService(TenantDirectory tenants, AppProperties props) {
        this.tenants = tenants;
        this.props = props;
    }

    public Map<String, Object> demoInfo() {
        List<Map<String, Object>> list = tenants.findAll().stream().map(this::tenantView).toList();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("smsCode", props.demo().smsCode());
        out.put("tenants", list);
        return out;
    }

    private Map<String, Object> tenantView(Tenant t) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("slug", t.slug());
        m.put("name", t.name());
        m.put("plan", t.plan());
        m.put("limits", Map.of("maxMembers", t.maxMembers(), "maxBookings", t.maxBookings()));
        m.put("brand", t.brand());
        List<Map<String, Object>> users = DemoSeedData.USERS.getOrDefault(t.slug(), List.of()).stream()
                .map(PlatformService::userView)
                .toList();
        m.put("users", users);
        m.put("seedBookingIds", DemoSeedData.SEED_BOOKING_IDS.getOrDefault(t.slug(), List.of()));
        m.put("foreignBookingId", DemoSeedData.FOREIGN_BOOKING_ID.getOrDefault(t.slug(), 0L));
        return m;
    }

    private static Map<String, Object> userView(SeedUser u) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("name", u.name());
        m.put("email", u.email());
        m.put("phone", u.phone());
        m.put("password", u.password());
        m.put("role", u.role());
        return m;
    }

    public long foreignBookingId(String slug) {
        return DemoSeedData.FOREIGN_BOOKING_ID.getOrDefault(slug, 0L);
    }
}
