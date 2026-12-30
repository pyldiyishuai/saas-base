package com.saasbase.page;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Component;

/**
 * 落地页区块目录（后端侧的契约）。
 * 前端 src/registry/blocks.tsx 是渲染实现的镜像；新增区块时必须两边同时登记，并更新 docs/catalog.md。
 * 租户页面 Schema 只允许引用这里登记过的 type / variant / props，其余一律拒绝。
 */
@Component
public class BlockCatalog {

    public record PropSpec(String name, String type, boolean required, String description) {
    }

    public record BlockDefinition(
            String type,
            String title,
            String description,
            List<String> variants,
            String defaultVariant,
            List<PropSpec> props) {
        public List<String> propNames() {
            return props.stream().map(PropSpec::name).toList();
        }
    }

    private final List<BlockDefinition> definitions = List.of(
            def("hero", "首屏 Hero", "落地页第一屏：标题、副标题与行动按钮",
                    List.of("split", "centered", "editorial"), "split",
                    prop("kicker", "string", false, "眉题小字（≤40）"),
                    prop("title", "string", true, "主标题（≤80）"),
                    prop("subtitle", "string", false, "副标题（≤200）"),
                    prop("primaryCta", "cta", false, "主按钮 {label, href}"),
                    prop("secondaryCta", "cta", false, "次按钮 {label, href}"),
                    prop("footnote", "string", false, "底部注脚（≤160）")),
            def("stats", "数据指标", "2~4 个数字指标",
                    List.of("row", "cards"), "row",
                    prop("title", "string", false, "标题（≤60）"),
                    prop("items", "stats[]", true, "1~4 项 {value, label}")),
            def("features", "服务特色", "服务/卖点卡片",
                    List.of("grid", "list"), "grid",
                    prop("title", "string", false, "标题（≤60）"),
                    prop("subtitle", "string", false, "副标题（≤160）"),
                    prop("items", "features[]", true, "1~6 项 {title, description}")),
            def("menu", "价目/课程表", "带价格或标签的条目列表（咖啡菜单 / 课程表通用）",
                    List.of("list", "cards"), "list",
                    prop("title", "string", false, "标题（≤60）"),
                    prop("subtitle", "string", false, "副标题（≤160）"),
                    prop("items", "menu[]", true, "1~8 项 {name, description?, price, tag?}")),
            def("pricing", "会员套餐", "套餐价格卡片",
                    List.of("cards", "compact"), "cards",
                    prop("title", "string", false, "标题（≤60）"),
                    prop("subtitle", "string", false, "副标题（≤160）"),
                    prop("tiers", "tiers[]", true, "1~4 个套餐 {name, price, period?, description?, features[], highlighted?, cta?}")),
            def("testimonials", "用户评价", "顾客评价引用",
                    List.of("cards", "quotes"), "cards",
                    prop("title", "string", false, "标题（≤60）"),
                    prop("items", "testimonials[]", true, "1~4 项 {quote, author, role?}")),
            def("cta", "行动号召", "页面底部的转化横幅",
                    List.of("banner", "boxed"), "banner",
                    prop("title", "string", true, "标题（≤80）"),
                    prop("subtitle", "string", false, "副标题（≤200）"),
                    prop("button", "cta", true, "按钮 {label, href}")),
            def("footer", "页脚", "版权与页脚链接",
                    List.of("simple", "columns"), "simple",
                    prop("note", "string", true, "品牌一句话（≤120）"),
                    prop("links", "links[]", false, "0~4 项 {label, href}"),
                    prop("copyright", "string", false, "版权行（≤120）")));

    private final Map<String, BlockDefinition> byType = new LinkedHashMap<>();

    public BlockCatalog() {
        for (BlockDefinition d : definitions) {
            byType.put(d.type(), d);
        }
    }

    public List<BlockDefinition> definitions() {
        return definitions;
    }

    public BlockDefinition find(String type) {
        return byType.get(type);
    }

    private static BlockDefinition def(String type, String title, String description,
                                       List<String> variants, String defaultVariant, PropSpec... props) {
        return new BlockDefinition(type, title, description, variants, defaultVariant, List.of(props));
    }

    private static PropSpec prop(String name, String type, boolean required, String description) {
        return new PropSpec(name, type, required, description);
    }
}
