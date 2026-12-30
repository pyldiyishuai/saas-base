package com.saasbase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.util.List;

import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.saasbase.support.CleanMigrateConfig;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 端到端 API 集成测试（MockMvc 走完整 Filter 链：TenantEntryFilter -> Spring Security -> Controller），
 * 直连本地 PostgreSQL 16（saas_app 账号，受 RLS 约束）。
 *
 * 类内用 @Order 固定顺序：B 店的"第 4 人 / 第 4 条预约"上限、C 店注册同名邮箱等会改变数据库状态。
 * 整个上下文启动时 Flyway clean + migrate，因此每次 mvn test 都从同一初始状态开始。
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(CleanMigrateConfig.class)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class ApiIntegrationTest {

    private static final String HOST_A = "shop-a.localhost";
    private static final String HOST_B = "shop-b.localhost";
    private static final String HOST_C = "shop-c.localhost";
    private static final String HOST_PLATFORM = "localhost";

    @Autowired
    MockMvc mvc;

    @Autowired
    ObjectMapper json;

    // ------------------------------------------------------------------ helpers

    private MvcResult perform(MockHttpServletRequestBuilder builder, String host, String token) throws Exception {
        if (host != null) {
            builder.header("Host", host);
        }
        if (token != null) {
            builder.header("Authorization", "Bearer " + token);
        }
        return mvc.perform(builder).andReturn();
    }

    private MvcResult getReq(String path, String host, String token) throws Exception {
        return perform(get(path), host, token);
    }

    private MvcResult postReq(String path, String host, String token, String body) throws Exception {
        MockHttpServletRequestBuilder builder = post(path)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body.getBytes(StandardCharsets.UTF_8));
        return perform(builder, host, token);
    }

    private JsonNode body(MvcResult result) throws Exception {
        String text = result.getResponse().getContentAsString(StandardCharsets.UTF_8);
        return text.isBlank() ? null : json.readTree(text);
    }

    private int status(MvcResult result) {
        return result.getResponse().getStatus();
    }

    private String loginToken(String host, String account, String password) throws Exception {
        MvcResult res = postReq("/api/auth/login", host, null,
                "{\"loginType\":\"password\",\"account\":\"" + account + "\",\"password\":\"" + password + "\"}");
        assertThat(status(res)).as("login %s @ %s -> %s", account, host, res.getResponse().getContentAsString(StandardCharsets.UTF_8)).isEqualTo(200);
        return body(res).get("token").stringValue();
    }

    // ------------------------------------------------------------------ 1. platform / entry

    @Test
    @Order(1)
    void platformEndpointsAndTenantEntryResolution() throws Exception {
        // 健康检查（裸 localhost）
        MvcResult health = getReq("/api/health", HOST_PLATFORM, null);
        assertThat(status(health)).isEqualTo(200);
        assertThat(body(health).get("status").stringValue()).isEqualTo("ok");

        // 导览数据：3 个租户按固定顺序 A/B/C
        MvcResult info = getReq("/api/platform/demo-info", HOST_PLATFORM, null);
        assertThat(status(info)).isEqualTo(200);
        JsonNode infoBody = body(info);
        assertThat(infoBody.get("smsCode").stringValue()).isEqualTo("123456");
        JsonNode tenants = infoBody.get("tenants");
        assertThat(tenants.size()).isEqualTo(3);
        assertThat(tenants.get(0).get("slug").stringValue()).isEqualTo("shop-a");
        assertThat(tenants.get(1).get("slug").stringValue()).isEqualTo("shop-b");
        assertThat(tenants.get(2).get("slug").stringValue()).isEqualTo("shop-c");
        assertThat(tenants.get(2).get("brand").get("themePack").stringValue()).isEqualTo("ink");

        // 区块目录：8 种区块 + 注册表 ID
        MvcResult catalog = getReq("/api/catalog", HOST_PLATFORM, null);
        assertThat(status(catalog)).isEqualTo(200);
        JsonNode catalogBody = body(catalog);
        assertThat(catalogBody.get("blocks").size()).isEqualTo(8);
        List<String> types = catalogBody.get("blocks").values().stream().map(n -> n.get("type").stringValue()).toList();
        assertThat(types).containsExactly("hero", "stats", "features", "menu", "pricing", "testimonials", "cta", "footer");
        assertThat(catalogBody.get("registry").get("themePacks").toString()).contains("default", "ink");

        // 裸 localhost 不是租户：租户级接口一律 404，且是统一 JSON 错误格式
        MvcResult noTenant = getReq("/api/brand-config", HOST_PLATFORM, null);
        assertThat(status(noTenant)).isEqualTo(404);
        assertThat(body(noTenant).get("error").stringValue()).contains("未识别租户入口");

        MvcResult noTenantMe = getReq("/api/me", HOST_PLATFORM, null);
        assertThat(status(noTenantMe)).isEqualTo(404);

        // 未知租户：任何 API（Host 入口和路径入口）都 404 JSON
        assertThat(status(getReq("/api/brand-config", "nope.localhost", null))).isEqualTo(404);
        assertThat(status(getReq("/t/nope/api/brand-config", HOST_PLATFORM, null))).isEqualTo(404);
        // 未知租户的 SPA 页面路由返回前端外壳（前端调 brand-config 得到 404 后展示"未找到租户入口"页）
        MvcResult unknownHostPage = getReq("/login", "nope.localhost", null);
        assertThat(status(unknownHostPage)).isEqualTo(200);
        assertThat(unknownHostPage.getResponse().getContentAsString(StandardCharsets.UTF_8)).contains("<div id=\"root\">");
        // 但未知租户下的非页面路径仍然 404，不会被当成 SPA 路由放行
        assertThat(status(getReq("/some/other/path", "nope.localhost", null))).isEqualTo(404);
        assertThat(status(getReq("/t/nope/some/other/path", HOST_PLATFORM, null))).isEqualTo(404);
    }

    // ------------------------------------------------------------------ 2. brand config per tenant

    @Test
    @Order(2)
    void brandConfigReflectsThemePackLoginTemplateAndTokens() throws Exception {
        JsonNode a = body(getReq("/api/brand-config", HOST_A, null));
        assertThat(a.get("slug").stringValue()).isEqualTo("shop-a");
        assertThat(a.get("brand").get("themePack").stringValue()).isEqualTo("default");
        assertThat(a.get("brand").get("loginTemplate").stringValue()).isEqualTo("split");
        assertThat(a.get("brand").get("buttonShape").stringValue()).isEqualTo("rounded");
        assertThat(a.get("brand").get("tokens").get("primary").stringValue()).isEqualTo("#7C3AED");
        assertThat(a.get("brand").get("loginMethods").toString()).isEqualTo("[\"phone_code\",\"password\"]");
        assertThat(a.get("limits").get("maxMembers").intValue()).isEqualTo(20);
        assertThat(a.get("limits").get("maxBookings").intValue()).isEqualTo(500);

        JsonNode b = body(getReq("/api/brand-config", HOST_B, null));
        assertThat(b.get("brand").get("themePack").stringValue()).isEqualTo("default");
        assertThat(b.get("brand").get("buttonShape").stringValue()).isEqualTo("pill");
        assertThat(b.get("brand").get("tokens").get("primary").stringValue()).isEqualTo("#2563EB");
        assertThat(b.get("brand").get("loginMethods").toString()).isEqualTo("[\"password\"]");
        assertThat(b.get("limits").get("maxMembers").intValue()).isEqualTo(3);
        assertThat(b.get("limits").get("maxBookings").intValue()).isEqualTo(3);

        JsonNode c = body(getReq("/api/brand-config", HOST_C, null));
        assertThat(c.get("brand").get("themePack").stringValue()).isEqualTo("ink");
        assertThat(c.get("brand").get("loginTemplate").stringValue()).isEqualTo("editorial");
        assertThat(c.get("brand").get("buttonShape").stringValue()).isEqualTo("pill");
        assertThat(c.get("brand").get("tokens").get("primary").stringValue()).isEqualTo("#FF7A2F");
        assertThat(c.get("brand").get("tokens").get("background").stringValue()).isEqualTo("#0C0A09");
        assertThat(c.get("brand").get("tokens").get("foreground").stringValue()).isEqualTo("#F5F1EA");
        assertThat(c.get("brand").get("tokens").get("onPrimary").stringValue()).isEqualTo("#1C1917");

        // 路径入口 /t/{slug}/... ：裸 localhost 下也能进店
        JsonNode cByPath = body(getReq("/t/shop-c/api/brand-config", HOST_PLATFORM, null));
        assertThat(cByPath.get("slug").stringValue()).isEqualTo("shop-c");
        assertThat(cByPath.get("brand").get("themePack").stringValue()).isEqualTo("ink");

        // 路径入口优先于 Host：shop-a.localhost + /t/shop-b/... 进入的是 B 店
        JsonNode bByPath = body(getReq("/t/shop-b/api/brand-config", HOST_A, null));
        assertThat(bByPath.get("slug").stringValue()).isEqualTo("shop-b");
    }

    // ------------------------------------------------------------------ 3. page schema from DB

    @Test
    @Order(3)
    void landingPageSchemaIsServedPerTenant() throws Exception {
        MvcResult aRes = getReq("/api/pages/home", HOST_A, null);
        assertThat(status(aRes)).isEqualTo(200);
        JsonNode a = body(aRes);
        assertThat(a.get("version").intValue()).isEqualTo(1);
        assertThat(a.get("blocks").size()).isEqualTo(7);
        assertThat(a.get("blocks").get(0).get("type").stringValue()).isEqualTo("hero");
        assertThat(a.get("blocks").get(0).get("variant").stringValue()).isEqualTo("split");

        JsonNode c = body(getReq("/api/pages/home", HOST_C, null));
        assertThat(c.get("blocks").get(0).get("variant").stringValue()).isEqualTo("editorial");
        List<String> cTypes = c.get("blocks").values().stream().map(n -> n.get("type").stringValue()).toList();
        assertThat(cTypes).contains("menu", "testimonials", "cta");

        MvcResult missing = getReq("/api/pages/nope", HOST_A, null);
        assertThat(status(missing)).isEqualTo(404);
        assertThat(body(missing).get("error").stringValue()).contains("页面不存在");
    }

    // ------------------------------------------------------------------ 4. auth token & entry binding

    @Test
    @Order(4)
    void tokenIsBoundToTenantEntryAndTamperingFails() throws Exception {
        MvcResult loginRes = postReq("/api/auth/login", HOST_A, null,
                "{\"loginType\":\"password\",\"account\":\"zhang@demo.local\",\"password\":\"demo1234\"}");
        assertThat(status(loginRes)).isEqualTo(200);
        JsonNode login = body(loginRes);
        assertThat(login.get("user").get("role").stringValue()).isEqualTo("owner");
        assertThat(login.get("user").get("tenantId").longValue()).isEqualTo(1L);
        assertThat(login.get("user").toString()).doesNotContain("password");
        String token = login.get("token").stringValue();

        // 本店入口 + 本店 token：/api/me 正常
        MvcResult me = getReq("/api/me", HOST_A, token);
        assertThat(status(me)).isEqualTo(200);
        JsonNode meBody = body(me);
        assertThat(meBody.get("user").get("email").stringValue()).isEqualTo("zhang@demo.local");
        assertThat(meBody.get("tenant").get("slug").stringValue()).isEqualTo("shop-a");
        assertThat(meBody.get("usage").get("members").intValue()).isEqualTo(2);
        assertThat(meBody.get("token").get("tid").longValue()).isEqualTo(1L);
        assertThat(meBody.get("demo").get("foreignBookingId").longValue()).isEqualTo(3L);

        // 同一 token 拿到别家入口：401（tid 与入口租户不一致）
        MvcResult crossEntry = getReq("/api/me", HOST_B, token);
        assertThat(status(crossEntry)).isEqualTo(401);
        assertThat(body(crossEntry).get("error").stringValue()).contains("未登录");

        // 路径入口带同一 token：正常
        assertThat(status(getReq("/t/shop-a/api/me", HOST_PLATFORM, token))).isEqualTo(200);

        // 篡改签名 / 乱写 token：401
        assertThat(status(getReq("/api/me", HOST_A, token + "x"))).isEqualTo(401);
        String tamperedPayload = token.substring(0, 10) + (token.charAt(10) == 'A' ? 'B' : 'A') + token.substring(11);
        assertThat(status(getReq("/api/me", HOST_A, tamperedPayload))).isEqualTo(401);
        assertThat(status(getReq("/api/me", HOST_A, "not-a-jwt"))).isEqualTo(401);

        // 无 token：401，JSON 格式统一
        MvcResult noToken = getReq("/api/me", HOST_A, null);
        assertThat(status(noToken)).isEqualTo(401);
        assertThat(body(noToken).get("error").stringValue()).isNotBlank();
    }

    // ------------------------------------------------------------------ 5. same email, different password per tenant

    @Test
    @Order(5)
    void sameEmailIsIsolatedPerTenant() throws Exception {
        // B 店的 zhang@demo.local 密码是 gym5678，不是 A 店的 demo1234
        assertThat(status(postReq("/api/auth/login", HOST_B, null,
                "{\"loginType\":\"password\",\"account\":\"zhang@demo.local\",\"password\":\"demo1234\"}"))).isEqualTo(401);
        assertThat(status(postReq("/api/auth/login", HOST_A, null,
                "{\"loginType\":\"password\",\"account\":\"zhang@demo.local\",\"password\":\"gym5678\"}"))).isEqualTo(401);

        MvcResult bLogin = postReq("/api/auth/login", HOST_B, null,
                "{\"loginType\":\"password\",\"account\":\"zhang@demo.local\",\"password\":\"gym5678\"}");
        assertThat(status(bLogin)).isEqualTo(200);
        assertThat(body(bLogin).get("user").get("tenantId").longValue()).isEqualTo(2L);

        // 手机号找回账号：同一手机号 13800000001 在 A / B 指向各自租户的用户
        MvcResult byPhoneA = postReq("/api/auth/login", HOST_A, null,
                "{\"loginType\":\"password\",\"account\":\"13800000001\",\"password\":\"demo1234\"}");
        assertThat(status(byPhoneA)).isEqualTo(200);
        assertThat(body(byPhoneA).get("user").get("email").stringValue()).isEqualTo("zhang@demo.local");
        assertThat(body(byPhoneA).get("user").get("tenantId").longValue()).isEqualTo(1L);

        // 登录失败不区分"账号不存在"和"密码错误"
        MvcResult noSuchUser = postReq("/api/auth/login", HOST_A, null,
                "{\"loginType\":\"password\",\"account\":\"ghost@demo.local\",\"password\":\"demo1234\"}");
        MvcResult wrongPass = postReq("/api/auth/login", HOST_A, null,
                "{\"loginType\":\"password\",\"account\":\"zhang@demo.local\",\"password\":\"wrongpass\"}");
        assertThat(status(noSuchUser)).isEqualTo(401);
        assertThat(status(wrongPass)).isEqualTo(401);
        assertThat(body(noSuchUser).get("error").stringValue()).isEqualTo(body(wrongPass).get("error").stringValue());
    }

    // ------------------------------------------------------------------ 6. login methods enforced server-side

    @Test
    @Order(6)
    void loginMethodsAreEnforcedByServerNotJustHiddenInUi() throws Exception {
        // B 店只开了 password：验证码发送与验证码登录都被服务端 403
        MvcResult bSend = postReq("/api/auth/send-code", HOST_B, null, "{\"phone\":\"13800000001\"}");
        assertThat(status(bSend)).isEqualTo(403);
        MvcResult bCodeLogin = postReq("/api/auth/login", HOST_B, null,
                "{\"loginType\":\"phone_code\",\"phone\":\"13800000001\",\"code\":\"123456\"}");
        assertThat(status(bCodeLogin)).isEqualTo(403);

        // A 店开了 phone_code
        MvcResult aSend = postReq("/api/auth/send-code", HOST_A, null, "{\"phone\":\"13800000001\"}");
        assertThat(status(aSend)).isEqualTo(200);
        assertThat(body(aSend).get("demoCode").stringValue()).isEqualTo("123456");

        assertThat(status(postReq("/api/auth/login", HOST_A, null,
                "{\"loginType\":\"phone_code\",\"phone\":\"13800000001\",\"code\":\"000000\"}"))).isEqualTo(401);
        MvcResult aCodeLogin = postReq("/api/auth/login", HOST_A, null,
                "{\"loginType\":\"phone_code\",\"phone\":\"13800000001\",\"code\":\"123456\"}");
        assertThat(status(aCodeLogin)).isEqualTo(200);
        assertThat(body(aCodeLogin).get("user").get("email").stringValue()).isEqualTo("zhang@demo.local");

        // C 店也开了 phone_code（editorial 登录模板会用到）
        MvcResult cSend = postReq("/api/auth/send-code", HOST_C, null, "{\"phone\":\"13800000003\"}");
        assertThat(status(cSend)).isEqualTo(200);
        MvcResult cCodeLogin = postReq("/api/auth/login", HOST_C, null,
                "{\"loginType\":\"phone_code\",\"phone\":\"13800000003\",\"code\":\"123456\"}");
        assertThat(status(cCodeLogin)).isEqualTo(200);
        assertThat(body(cCodeLogin).get("user").get("email").stringValue()).isEqualTo("chen@demo.local");

        // 不存在的手机号 + 正确验证码：同样 401，不泄露号码是否存在
        assertThat(status(postReq("/api/auth/login", HOST_A, null,
                "{\"loginType\":\"phone_code\",\"phone\":\"13900000000\",\"code\":\"123456\"}"))).isEqualTo(401);

        // 非法 loginType
        assertThat(status(postReq("/api/auth/login", HOST_A, null,
                "{\"loginType\":\"sso\",\"account\":\"zhang@demo.local\",\"password\":\"demo1234\"}"))).isEqualTo(400);
    }

    // ------------------------------------------------------------------ 7. bookings isolation

    @Test
    @Order(7)
    void bookingsAreIsolatedAndBodyTenantIdIsIgnored() throws Exception {
        String tokenA = loginToken(HOST_A, "zhang@demo.local", "demo1234");
        String tokenB = loginToken(HOST_B, "zhang@demo.local", "gym5678");

        // 请求体里塞 tenantId=2：不会生效，预约仍然落在入口租户 A（id=1）
        MvcResult created = postReq("/api/bookings", HOST_A, tokenA,
                "{\"title\":\"注入测试\",\"note\":\"body 里写了 tenantId=2\",\"tenantId\":2,\"tenant_id\":2}");
        assertThat(status(created)).isEqualTo(201);
        JsonNode createdBody = body(created);
        assertThat(createdBody.get("tenantId").longValue()).isEqualTo(1L);
        assertThat(createdBody.get("ownerUserId").longValue()).isEqualTo(1L);
        assertThat(createdBody.get("status").stringValue()).isEqualTo("pending");

        // A 店 token 读 B 店的种子预约 id=3：404（不区分"不存在"与"属于别家"）
        MvcResult foreign = getReq("/api/bookings/3", HOST_A, tokenA);
        assertThat(status(foreign)).isEqualTo(404);
        assertThat(body(foreign).get("error").stringValue()).isEqualTo("预约不存在");

        // A 店 token 拿到 B 店入口：401
        assertThat(status(getReq("/api/bookings/3", HOST_B, tokenA))).isEqualTo(401);

        // B 店 token 读自己的预约 3 正常，读 A 店的 1 是 404
        MvcResult ownB = getReq("/api/bookings/3", HOST_B, tokenB);
        assertThat(status(ownB)).isEqualTo(200);
        assertThat(body(ownB).get("title").stringValue()).isEqualTo("力量训练体验课");
        assertThat(body(ownB).get("tenantId").longValue()).isEqualTo(2L);
        assertThat(status(getReq("/api/bookings/1", HOST_B, tokenB))).isEqualTo(404);

        // 列表只包含本租户数据
        JsonNode listA = body(getReq("/api/bookings", HOST_A, tokenA));
        assertThat(listA.size()).isEqualTo(3); // 2 条种子 + 刚创建的 1 条
        for (JsonNode b : listA.values()) {
            assertThat(b.get("tenantId").longValue()).isEqualTo(1L);
        }
        JsonNode listB = body(getReq("/api/bookings", HOST_B, tokenB));
        assertThat(listB.size()).isEqualTo(2);
        for (JsonNode b : listB.values()) {
            assertThat(b.get("tenantId").longValue()).isEqualTo(2L);
        }

        // 路径入口下单同样只认入口租户
        MvcResult createdByPath = postReq("/t/shop-a/api/bookings", HOST_PLATFORM, tokenA,
                "{\"title\":\"路径入口预约\"}");
        assertThat(status(createdByPath)).isEqualTo(201);
        assertThat(body(createdByPath).get("tenantId").longValue()).isEqualTo(1L);

        // 参数校验
        assertThat(status(postReq("/api/bookings", HOST_A, tokenA, "{\"title\":\"   \"}"))).isEqualTo(400);
        assertThat(status(postReq("/api/bookings", HOST_A, tokenA, "not-json"))).isEqualTo(400);
        // 未登录
        assertThat(status(getReq("/api/bookings", HOST_A, null))).isEqualTo(401);
        // 不存在的预约 id（本店也没有）
        assertThat(status(getReq("/api/bookings/999999", HOST_A, tokenA))).isEqualTo(404);
        // 非法 id 类型
        assertThat(status(getReq("/api/bookings/abc", HOST_A, tokenA))).isEqualTo(400);
    }

    // ------------------------------------------------------------------ 8. plan limits on shop-b

    @Test
    @Order(8)
    void freePlanLimitsAreEnforcedOnShopB() throws Exception {
        // 同店重复邮箱：409
        MvcResult dup = postReq("/api/auth/register", HOST_B, null,
                "{\"name\":\"重复邮箱\",\"email\":\"zhang@demo.local\",\"password\":\"whatever1\"}");
        assertThat(status(dup)).isEqualTo(409);
        assertThat(body(dup).get("error").stringValue()).contains("已在本店注册");

        // 第 3 位成员：成功（B 店种子 2 人，上限 3 人）
        MvcResult third = postReq("/api/auth/register", HOST_B, null,
                "{\"name\":\"新会员\",\"email\":\"new@demo.local\",\"phone\":\"13800000009\",\"password\":\"newpass1\"}");
        assertThat(status(third)).isEqualTo(201);
        String newToken = body(third).get("token").stringValue();
        assertThat(body(third).get("user").get("tenantId").longValue()).isEqualTo(2L);
        assertThat(body(third).get("user").get("role").stringValue()).isEqualTo("member");
        MvcResult newMe = getReq("/api/me", HOST_B, newToken);
        assertThat(status(newMe)).isEqualTo(200);
        assertThat(body(newMe).get("usage").get("members").intValue()).isEqualTo(3);

        // 第 4 位成员：403 套餐上限
        MvcResult fourth = postReq("/api/auth/register", HOST_B, null,
                "{\"name\":\"第四人\",\"email\":\"fourth@demo.local\",\"password\":\"newpass1\"}");
        assertThat(status(fourth)).isEqualTo(403);
        assertThat(body(fourth).get("error").stringValue()).contains("成员名额已满");

        // 预约上限：B 店种子 2 条，上限 3 条
        String tokenB = loginToken(HOST_B, "zhang@demo.local", "gym5678");
        MvcResult thirdBooking = postReq("/api/bookings", HOST_B, tokenB, "{\"title\":\"第 3 条预约\"}");
        assertThat(status(thirdBooking)).isEqualTo(201);
        MvcResult fourthBooking = postReq("/api/bookings", HOST_B, tokenB, "{\"title\":\"第 4 条预约\"}");
        assertThat(status(fourthBooking)).isEqualTo(403);
        assertThat(body(fourthBooking).get("error").stringValue()).contains("预约数量已达套餐上限");
        assertThat(body(getReq("/api/bookings", HOST_B, tokenB)).size()).isEqualTo(3);

        // 新注册的成员可以在 B 店登录
        assertThat(status(postReq("/api/auth/login", HOST_B, null,
                "{\"loginType\":\"password\",\"account\":\"new@demo.local\",\"password\":\"newpass1\"}"))).isEqualTo(200);
    }

    // ------------------------------------------------------------------ 9. cross-tenant registration

    @Test
    @Order(9)
    void sameEmailCanRegisterSeparatelyInAnotherTenant() throws Exception {
        // C 店可以注册 li@demo.local（A 店已有同名邮箱，互不影响）
        MvcResult regC = postReq("/api/auth/register", HOST_C, null,
                "{\"name\":\"李娜\",\"email\":\"li@demo.local\",\"password\":\"coffee999\"}");
        assertThat(status(regC)).isEqualTo(201);
        assertThat(body(regC).get("user").get("tenantId").longValue()).isEqualTo(3L);

        // C 店重复注册同一邮箱：409
        assertThat(status(postReq("/api/auth/register", HOST_C, null,
                "{\"name\":\"李娜\",\"email\":\"li@demo.local\",\"password\":\"coffee999\"}"))).isEqualTo(409);

        // C 店重复使用 chen 的手机号：409
        MvcResult dupPhone = postReq("/api/auth/register", HOST_C, null,
                "{\"name\":\"手机撞号\",\"email\":\"other@demo.local\",\"phone\":\"13800000003\",\"password\":\"coffee999\"}");
        assertThat(status(dupPhone)).isEqualTo(409);
        assertThat(body(dupPhone).get("error").stringValue()).contains("手机号");

        // A 店里的 li@demo.local 仍是原密码，C 店的是新密码
        assertThat(status(postReq("/api/auth/login", HOST_A, null,
                "{\"loginType\":\"password\",\"account\":\"li@demo.local\",\"password\":\"demo1234\"}"))).isEqualTo(200);
        assertThat(status(postReq("/api/auth/login", HOST_A, null,
                "{\"loginType\":\"password\",\"account\":\"li@demo.local\",\"password\":\"coffee999\"}"))).isEqualTo(401);
        assertThat(status(postReq("/api/auth/login", HOST_C, null,
                "{\"loginType\":\"password\",\"account\":\"li@demo.local\",\"password\":\"coffee999\"}"))).isEqualTo(200);
        assertThat(status(postReq("/api/auth/login", HOST_C, null,
                "{\"loginType\":\"password\",\"account\":\"li@demo.local\",\"password\":\"demo1234\"}"))).isEqualTo(401);

        // A 店也能注册新邮箱（未满员）
        MvcResult regA = postReq("/api/auth/register", HOST_A, null,
                "{\"name\":\"新客\",\"email\":\"fresh@demo.local\",\"phone\":\"13800000007\",\"password\":\"freshpass\"}");
        assertThat(status(regA)).isEqualTo(201);
        assertThat(body(regA).get("user").get("tenantId").longValue()).isEqualTo(1L);

        // 注册参数校验
        assertThat(status(postReq("/api/auth/register", HOST_A, null,
                "{\"name\":\"x\",\"email\":\"not-an-email\",\"password\":\"freshpass\"}"))).isEqualTo(400);
        assertThat(status(postReq("/api/auth/register", HOST_A, null,
                "{\"name\":\"x\",\"email\":\"abc@demo.local\",\"password\":\"123\"}"))).isEqualTo(400);
        assertThat(status(postReq("/api/auth/register", HOST_A, null,
                "{\"name\":\"x\",\"email\":\"abc@demo.local\",\"phone\":\"12345\",\"password\":\"freshpass\"}"))).isEqualTo(400);
    }

    // ------------------------------------------------------------------ 10. method / routing guards

    @Test
    @Order(10)
    void unknownApiRoutesAndWrongMethodsReturnJsonErrors() throws Exception {
        String tokenA = loginToken(HOST_A, "zhang@demo.local", "demo1234");
        MvcResult unknownWithAuth = getReq("/api/does-not-exist", HOST_A, tokenA);
        assertThat(status(unknownWithAuth)).isEqualTo(404);
        assertThat(body(unknownWithAuth).get("error").stringValue()).isNotBlank();

        MvcResult wrongMethod = getReq("/api/auth/login", HOST_A, null);
        assertThat(status(wrongMethod)).isEqualTo(405);
        assertThat(body(wrongMethod).get("error").stringValue()).isNotBlank();
    }

    // ------------------------------------------------------------------ 11. SPA entry pages

    @Test
    @Order(11)
    void spaRoutesServeIndexHtmlForHostAndPathEntries() throws Exception {
        // 平台导览页（裸 localhost）
        MvcResult launcher = getReq("/", HOST_PLATFORM, null);
        assertThat(status(launcher)).isEqualTo(200);
        assertThat(launcher.getResponse().getContentType()).startsWith("text/html");
        assertThat(launcher.getResponse().getContentAsString(StandardCharsets.UTF_8)).contains("<div id=\"root\">");

        // Host 入口：/login、/app 都返回 index.html
        MvcResult hostLogin = getReq("/login", HOST_A, null);
        assertThat(status(hostLogin)).isEqualTo(200);
        assertThat(hostLogin.getResponse().getContentAsString(StandardCharsets.UTF_8)).contains("<div id=\"root\">");
        MvcResult hostApp = getReq("/app", HOST_C, null);
        assertThat(status(hostApp)).isEqualTo(200);
        assertThat(hostApp.getResponse().getContentAsString(StandardCharsets.UTF_8)).contains("<div id=\"root\">");

        // 路径入口：/t/{slug}/、/t/{slug}/login、/t/{slug}/app（有无结尾斜杠都要能用）
        for (String path : List.of("/t/shop-a/", "/t/shop-a", "/t/shop-b/login", "/t/shop-c/app")) {
            MvcResult res = getReq(path, HOST_PLATFORM, null);
            assertThat(status(res)).as("SPA page %s", path).isEqualTo(200);
            assertThat(res.getResponse().getContentType()).as("content-type %s", path).startsWith("text/html");
            assertThat(res.getResponse().getContentAsString(StandardCharsets.UTF_8))
                    .as("body %s", path).contains("<div id=\"root\">");
        }

        // 未知租户的页面路径也返回 SPA 外壳（前端负责展示"未找到租户入口"），其 API 仍是 404 JSON
        MvcResult unknownPage = getReq("/t/nope/login", HOST_PLATFORM, null);
        assertThat(status(unknownPage)).isEqualTo(200);
        assertThat(unknownPage.getResponse().getContentAsString(StandardCharsets.UTF_8)).contains("<div id=\"root\">");
        MvcResult unknownApi = getReq("/t/nope/api/brand-config", HOST_PLATFORM, null);
        assertThat(status(unknownApi)).isEqualTo(404);
        assertThat(body(unknownApi).get("error").stringValue()).contains("未找到租户入口");
        MvcResult unknownOther = getReq("/t/nope/not-a-page", HOST_PLATFORM, null);
        assertThat(status(unknownOther)).isEqualTo(404);
        assertThat(body(unknownOther).get("error").stringValue()).contains("未找到租户入口");
    }
}
