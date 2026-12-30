-- =====================================================================
-- V2：演示租户（品牌配置 + 套餐限额）
-- 品牌配置 = 主题包（themePack）+ 令牌（tokens）+ 登录模板（loginTemplate）
--          + 登录方式（loginMethods）+ 组件变体（buttonShape）
-- 种子顺序固定：A=1，B=2，C=3
-- =====================================================================

INSERT INTO tenants (slug, name, plan, max_members, max_bookings, brand_config) VALUES
(
  'shop-a', 'A 理发店', '专业版', 20, 500,
  $json$
  {
    "displayName": "A 理发店",
    "logoText": "A",
    "welcomeText": "你好，欢迎来到 A 理发店",
    "subText": "预约、会员与造型服务，一个入口全部搞定。",
    "footerNote": "A 理发店 · 城市里的剪艺沙龙",
    "themePack": "default",
    "loginTemplate": "split",
    "buttonShape": "rounded",
    "loginMethods": ["phone_code", "password"],
    "tokens": {
      "primary": "#7C3AED",
      "primaryDark": "#5B21B6",
      "accent": "#EDE9FE",
      "background": "#FBFAFF",
      "foreground": "#17112B",
      "onPrimary": "#FFFFFF"
    }
  }
  $json$::jsonb
),
(
  'shop-b', 'B 健身房', '免费版', 3, 3,
  $json$
  {
    "displayName": "B 健身房",
    "logoText": "B",
    "welcomeText": "今天，也为自己练一次",
    "subText": "力量、有氧与团课，免费版同样认真对待每一次训练。",
    "footerNote": "B 健身房 · 燃力训练馆",
    "themePack": "default",
    "loginTemplate": "split",
    "buttonShape": "pill",
    "loginMethods": ["password"],
    "tokens": {
      "primary": "#2563EB",
      "primaryDark": "#1E3A8A",
      "accent": "#DBEAFE",
      "background": "#F8FAFF",
      "foreground": "#0F172A",
      "onPrimary": "#FFFFFF"
    }
  }
  $json$::jsonb
),
(
  'shop-c', 'C 咖啡', '专业版', 50, 2000,
  $json$
  {
    "displayName": "C 咖啡",
    "logoText": "C",
    "welcomeText": "今天想喝点什么？",
    "subText": "手冲、冷萃与季节限定，都在这一杯里。",
    "footerNote": "C 咖啡 · 城市角落的手冲吧台",
    "themePack": "ink",
    "loginTemplate": "editorial",
    "buttonShape": "pill",
    "loginMethods": ["password", "phone_code"],
    "tokens": {
      "primary": "#FF7A2F",
      "primaryDark": "#0C0A09",
      "accent": "#FFB347",
      "background": "#0C0A09",
      "foreground": "#F5F1EA",
      "onPrimary": "#1C1917"
    }
  }
  $json$::jsonb
);
