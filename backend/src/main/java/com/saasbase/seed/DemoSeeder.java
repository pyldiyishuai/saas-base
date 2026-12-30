package com.saasbase.seed;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import com.saasbase.auth.UserRepository;
import com.saasbase.booking.BookingRepository;
import com.saasbase.brand.BrandConfigValidator;
import com.saasbase.config.AppProperties;
import com.saasbase.page.PageRepository;
import com.saasbase.page.PageSchemaValidator;
import com.saasbase.seed.DemoSeedData.SeedBooking;
import com.saasbase.seed.DemoSeedData.SeedUser;
import com.saasbase.tenancy.Tenant;
import com.saasbase.tenancy.TenantDirectory;
import com.saasbase.tenancy.TenantTx;
import tools.jackson.databind.ObjectMapper;

/**
 * 演示数据播种（幂等）：租户由 V2 迁移写入；这里为每个租户在 RLS 事务内写入用户、预约、落地页 Schema。
 * 启动时会校验品牌配置与页面 Schema —— 非法配置直接让应用启动失败（fail fast），不进库。
 */
@Component
public class DemoSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DemoSeeder.class);

    private final TenantDirectory tenants;
    private final TenantTx tenantTx;
    private final UserRepository users;
    private final BookingRepository bookings;
    private final PageRepository pages;
    private final DemoPages demoPages;
    private final PageSchemaValidator pageValidator;
    private final PasswordEncoder passwordEncoder;
    private final AppProperties props;
    private final ObjectMapper json;

    public DemoSeeder(TenantDirectory tenants, TenantTx tenantTx, UserRepository users, BookingRepository bookings,
                      PageRepository pages, DemoPages demoPages, PageSchemaValidator pageValidator,
                      PasswordEncoder passwordEncoder, AppProperties props, ObjectMapper json) {
        this.tenants = tenants;
        this.tenantTx = tenantTx;
        this.users = users;
        this.bookings = bookings;
        this.pages = pages;
        this.demoPages = demoPages;
        this.pageValidator = pageValidator;
        this.passwordEncoder = passwordEncoder;
        this.props = props;
        this.json = json;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!props.demo().seedOnStartup()) {
            return;
        }
        for (Tenant tenant : tenants.findAll()) {
            BrandConfigValidator.validate(tenant.brand());
            String pageJson = demoPages.homePage(tenant.slug());
            pageValidator.validate(json.readTree(pageJson));
            boolean seeded = tenantTx.inTenant(tenant.id(), () -> seedTenant(tenant, pageJson));
            if (seeded) {
                log.info("Seeded demo tenant [{}] (id={}, themePack={})", tenant.slug(), tenant.id(), tenant.brand().themePack());
            }
        }
    }

    private boolean seedTenant(Tenant tenant, String pageJson) {
        if (users.countByTenant(tenant.id()) > 0) {
            pages.upsert(tenant.id(), "home", pageJson);
            return false;
        }
        Map<String, Long> userIds = new HashMap<>();
        for (SeedUser su : DemoSeedData.USERS.getOrDefault(tenant.slug(), List.of())) {
            long id = users.insert(tenant.id(), su.name(), su.email(), su.phone(),
                    passwordEncoder.encode(su.password()), su.role());
            userIds.put(su.email(), id);
        }
        for (SeedBooking sb : DemoSeedData.BOOKINGS.getOrDefault(tenant.slug(), List.of())) {
            Long ownerId = userIds.get(sb.ownerEmail());
            if (ownerId == null) {
                throw new IllegalStateException("种子预约引用了不存在的用户：" + sb.ownerEmail());
            }
            bookings.insertSeed(tenant.id(), ownerId, sb.title(), sb.note(), sb.status());
        }
        pages.upsert(tenant.id(), "home", pageJson);
        return true;
    }
}
