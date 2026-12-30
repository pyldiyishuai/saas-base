package com.saasbase.brand;

import java.util.Set;
import java.util.regex.Pattern;

/**
 * 品牌配置白名单校验（种子数据 / 未来配置写入接口共用）。
 * 任何字段不符合受控格式就直接拒绝，不让脏配置进库。
 */
public final class BrandConfigValidator {

    public static final Set<String> LOGIN_METHODS = Set.of("password", "phone_code");
    public static final Set<String> BUTTON_SHAPES = Set.of("rounded", "pill");
    private static final Pattern HEX_COLOR = Pattern.compile("^#[0-9A-Fa-f]{6}$");
    private static final Pattern ID = Pattern.compile("^[a-z0-9][a-z0-9-]{0,29}$");

    private BrandConfigValidator() {
    }

    public static void validate(BrandConfig c) {
        if (c == null) {
            throw new IllegalArgumentException("brand_config 不能为空");
        }
        requireText("displayName", c.displayName(), 1, 40);
        requireText("logoText", c.logoText(), 1, 3);
        requireText("welcomeText", c.welcomeText(), 1, 80);
        requireText("subText", c.subText(), 0, 200);
        requireText("footerNote", c.footerNote(), 0, 120);
        requireMatch("themePack", c.themePack(), ID);
        requireMatch("loginTemplate", c.loginTemplate(), ID);
        if (c.buttonShape() == null || !BUTTON_SHAPES.contains(c.buttonShape())) {
            throw new IllegalArgumentException("buttonShape 只能是 " + BUTTON_SHAPES);
        }
        if (c.loginMethods() == null || c.loginMethods().isEmpty()
                || !LOGIN_METHODS.containsAll(c.loginMethods())) {
            throw new IllegalArgumentException("loginMethods 只能包含 " + LOGIN_METHODS + " 且不能为空");
        }
        if (c.tokens() == null) {
            throw new IllegalArgumentException("tokens 不能为空");
        }
        BrandConfig.Tokens t = c.tokens();
        requireHex("tokens.primary", t.primary());
        requireHex("tokens.background", t.background());
        requireHex("tokens.foreground", t.foreground());
        requireOptionalHex("tokens.primaryDark", t.primaryDark());
        requireOptionalHex("tokens.accent", t.accent());
        requireOptionalHex("tokens.onPrimary", t.onPrimary());
    }

    private static void requireText(String field, String value, int min, int max) {
        if (value == null) {
            if (min == 0) return;
            throw new IllegalArgumentException(field + " 不能为空");
        }
        int len = value.length();
        if (len < min || len > max) {
            throw new IllegalArgumentException(field + " 长度需在 " + min + "~" + max + " 之间");
        }
    }

    private static void requireMatch(String field, String value, Pattern pattern) {
        if (value == null || !pattern.matcher(value).matches()) {
            throw new IllegalArgumentException(field + " 格式不合法：" + value);
        }
    }

    private static void requireHex(String field, String value) {
        if (value == null || !HEX_COLOR.matcher(value).matches()) {
            throw new IllegalArgumentException(field + " 必须是 #RRGGBB 颜色");
        }
    }

    private static void requireOptionalHex(String field, String value) {
        if (value != null) {
            requireHex(field, value);
        }
    }
}
