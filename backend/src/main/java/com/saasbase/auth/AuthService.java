package com.saasbase.auth;

import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import com.saasbase.auth.AuthDtos.AuthResponse;
import com.saasbase.auth.AuthDtos.LoginRequest;
import com.saasbase.auth.AuthDtos.RegisterRequest;
import com.saasbase.auth.AuthDtos.SendCodeRequest;
import com.saasbase.auth.AuthDtos.UserView;
import com.saasbase.common.ApiException;
import com.saasbase.config.AppProperties;
import com.saasbase.tenancy.Tenant;
import com.saasbase.tenancy.TenantTx;

/**
 * 登录 / 注册 / 验证码。全部在 TenantTx 里执行：租户 id 来自入口解析结果，不来自请求体。
 */
@Service
public class AuthService {

    private static final Pattern EMAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");
    private static final Pattern PHONE = Pattern.compile("^1\\d{10}$");

    private final UserRepository users;
    private final TenantTx tenantTx;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AppProperties props;

    public AuthService(UserRepository users, TenantTx tenantTx, PasswordEncoder passwordEncoder,
                       JwtService jwtService, AppProperties props) {
        this.users = users;
        this.tenantTx = tenantTx;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.props = props;
    }

    public AuthResponse login(Tenant tenant, LoginRequest req) {
        String type = trim(req.loginType());
        if (!type.equals("password") && !type.equals("phone_code")) {
            throw ApiException.badRequest("loginType 只能是 password 或 phone_code");
        }
        // 登录方式开关由租户配置决定，服务端强制校验（前端隐藏不算数）
        if (!tenant.brand().allowsMethod(type)) {
            throw ApiException.forbidden("本店未开启该登录方式");
        }

        return tenantTx.inTenant(tenant.id(), () -> {
            UserRow user;
            if (type.equals("password")) {
                String account = trim(req.account());
                String password = req.password() == null ? "" : req.password();
                if (account.isEmpty() || password.isEmpty()) {
                    throw ApiException.badRequest("请输入账号和密码");
                }
                Optional<UserRow> found = account.contains("@")
                        ? users.findByEmail(tenant.id(), account)
                        : users.findByPhone(tenant.id(), account);
                // 统一报错，不区分"账号不存在"和"密码错误"，更不泄露别家是否存在
                if (found.isEmpty() || !passwordEncoder.matches(password, found.get().passwordHash())) {
                    throw ApiException.unauthorized("账号或密码不正确");
                }
                user = found.get();
            } else {
                String phone = trim(req.phone());
                String code = trim(req.code());
                if (phone.isEmpty() || code.isEmpty()) {
                    throw ApiException.badRequest("请输入手机号和验证码");
                }
                if (!props.demo().smsCode().equals(code)) {
                    throw ApiException.unauthorized("手机号或验证码不正确");
                }
                user = users.findByPhone(tenant.id(), phone)
                        .orElseThrow(() -> ApiException.unauthorized("手机号或验证码不正确"));
            }
            return new AuthResponse(jwtService.issue(user), UserView.of(user));
        });
    }

    public AuthResponse register(Tenant tenant, RegisterRequest req) {
        String name = trim(req.name());
        String email = trim(req.email()).toLowerCase(Locale.ROOT);
        String phone = trim(req.phone());
        String password = req.password() == null ? "" : req.password();

        if (name.isEmpty() || name.length() > 30) {
            throw ApiException.badRequest("姓名需为 1~30 个字符");
        }
        if (email.length() > 100 || !EMAIL.matcher(email).matches()) {
            throw ApiException.badRequest("邮箱格式不正确");
        }
        if (!phone.isEmpty() && !PHONE.matcher(phone).matches()) {
            throw ApiException.badRequest("手机号格式不正确（11 位，1 开头）");
        }
        if (password.length() < 6 || password.length() > 72) {
            throw ApiException.badRequest("密码长度需为 6~72 位");
        }
        String phoneOrNull = phone.isEmpty() ? null : phone;
        String hash = passwordEncoder.encode(password);

        try {
            return tenantTx.inTenant(tenant.id(), () -> {
                int members = users.countByTenant(tenant.id());
                if (members >= tenant.maxMembers()) {
                    throw ApiException.forbidden("本店成员名额已满（" + tenant.plan() + "上限 " + tenant.maxMembers() + " 人）");
                }
                if (users.findByEmail(tenant.id(), email).isPresent()) {
                    throw ApiException.conflict("该邮箱已在本店注册");
                }
                if (phoneOrNull != null && users.findByPhone(tenant.id(), phoneOrNull).isPresent()) {
                    throw ApiException.conflict("该手机号已在本店注册");
                }
                long id = users.insert(tenant.id(), name, email, phoneOrNull, hash, "member");
                UserRow user = users.findById(tenant.id(), id)
                        .orElseThrow(() -> new IllegalStateException("registered user not found"));
                return new AuthResponse(jwtService.issue(user), UserView.of(user));
            });
        } catch (DuplicateKeyException ex) {
            // 并发注册同一邮箱/手机号时，最终由数据库唯一键兜底
            throw ApiException.conflict("该邮箱或手机号已在本店注册");
        }
    }

    public Map<String, Object> sendCode(Tenant tenant, SendCodeRequest req) {
        if (!tenant.brand().allowsMethod("phone_code")) {
            throw ApiException.forbidden("本店未开启手机号验证码登录");
        }
        String phone = trim(req.phone());
        if (!PHONE.matcher(phone).matches()) {
            throw ApiException.badRequest("请输入正确的 11 位手机号");
        }
        String code = props.demo().smsCode();
        return Map.of(
                "sent", true,
                "demoCode", code,
                "message", "演示环境已自动填入验证码 " + code + "（生产环境会真实下发短信）");
    }

    private static String trim(String s) {
        return s == null ? "" : s.trim();
    }
}
