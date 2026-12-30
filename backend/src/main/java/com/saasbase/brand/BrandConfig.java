package com.saasbase.brand;

import java.util.List;

/**
 * 租户品牌配置（tenants.brand_config JSONB 的类型化视图）。
 *
 * 定制分层在这里可见：
 *   themePack      主题包（令牌预设 + 默认视觉风格）       例如 default / ink
 *   tokens         设计令牌（颜色，前端映射为 CSS 变量）     只允许 #RRGGBB
 *   loginTemplate  登录页模板                             例如 split / editorial
 *   buttonShape    组件变体（按钮形状）                     rounded / pill
 *   loginMethods   登录方式开关                            password / phone_code
 *
 * 安全约束：这里只有受控枚举和颜色值，永远不能出现自定义 JS / HTML / 任意 CSS。
 */
public record BrandConfig(
        String displayName,
        String logoText,
        String welcomeText,
        String subText,
        String footerNote,
        String themePack,
        String loginTemplate,
        String buttonShape,
        List<String> loginMethods,
        Tokens tokens) {

    public record Tokens(
            String primary,
            String primaryDark,
            String accent,
            String background,
            String foreground,
            String onPrimary) {
    }

    public boolean allowsMethod(String method) {
        return loginMethods != null && loginMethods.contains(method);
    }
}
