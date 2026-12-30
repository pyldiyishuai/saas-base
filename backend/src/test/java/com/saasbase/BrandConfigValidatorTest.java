package com.saasbase;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;

import org.junit.jupiter.api.Test;

import com.saasbase.brand.BrandConfig;
import com.saasbase.brand.BrandConfigValidator;

/**
 * 品牌配置白名单校验：主题包 / 登录模板 / 按钮形状 / 登录方式 / 令牌颜色只能是受控值。
 */
class BrandConfigValidatorTest {

    private static BrandConfig valid() {
        return new BrandConfig("C 咖啡", "C", "今天想喝点什么？", "副标题", "页脚",
                "ink", "editorial", "pill", List.of("password", "phone_code"),
                new BrandConfig.Tokens("#FF7A2F", "#0C0A09", "#FFB347", "#0C0A09", "#F5F1EA", "#1C1917"));
    }

    private static BrandConfig withTokens(String primary, String background, String foreground) {
        BrandConfig b = valid();
        return new BrandConfig(b.displayName(), b.logoText(), b.welcomeText(), b.subText(), b.footerNote(),
                b.themePack(), b.loginTemplate(), b.buttonShape(), b.loginMethods(),
                new BrandConfig.Tokens(primary, b.tokens().primaryDark(), b.tokens().accent(), background, foreground, b.tokens().onPrimary()));
    }

    private static BrandConfig with(String themePack, String loginTemplate, String buttonShape, List<String> methods) {
        return new BrandConfig("店", "X", "欢迎", "", "",
                themePack, loginTemplate, buttonShape, methods, valid().tokens());
    }

    @Test
    void acceptsValidConfig() {
        assertThatCode(() -> BrandConfigValidator.validate(valid())).doesNotThrowAnyException();
    }

    @Test
    void rejectsNonHexColorsIncludingCssInjectionAttempts() {
        assertThatThrownBy(() -> BrandConfigValidator.validate(withTokens("red", "#FFFFFF", "#000000")))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("tokens.primary");
        assertThatThrownBy(() -> BrandConfigValidator.validate(withTokens("#12345", "#FFFFFF", "#000000")))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> BrandConfigValidator.validate(withTokens("#7C3AED; background:url(javascript:alert(1))", "#FFFFFF", "#000000")))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> BrandConfigValidator.validate(withTokens("#7C3AED", "rgb(0,0,0)", "#000000")))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("tokens.background");
        assertThatThrownBy(() -> BrandConfigValidator.validate(withTokens("#7C3AED", "#FFFFFF", null)))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("tokens.foreground");
    }

    @Test
    void rejectsUnregisteredIdsAndVariants() {
        assertThatThrownBy(() -> BrandConfigValidator.validate(with("Ink Theme", "editorial", "pill", List.of("password"))))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("themePack");
        assertThatThrownBy(() -> BrandConfigValidator.validate(with("ink", "editorial", "square", List.of("password"))))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("buttonShape");
        assertThatThrownBy(() -> BrandConfigValidator.validate(with("ink", "editorial", "pill", List.of("password", "sso"))))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("loginMethods");
        assertThatThrownBy(() -> BrandConfigValidator.validate(with("ink", "editorial", "pill", List.of())))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("loginMethods");
    }

    @Test
    void rejectsTooLongText() {
        BrandConfig base = valid();
        BrandConfig longName = new BrandConfig("很".repeat(41), base.logoText(), base.welcomeText(), base.subText(), base.footerNote(),
                base.themePack(), base.loginTemplate(), base.buttonShape(), base.loginMethods(), base.tokens());
        assertThatThrownBy(() -> BrandConfigValidator.validate(longName))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("displayName");
        BrandConfig longLogo = new BrandConfig(base.displayName(), "ABCD", base.welcomeText(), base.subText(), base.footerNote(),
                base.themePack(), base.loginTemplate(), base.buttonShape(), base.loginMethods(), base.tokens());
        assertThatThrownBy(() -> BrandConfigValidator.validate(longLogo))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("logoText");
    }
}
