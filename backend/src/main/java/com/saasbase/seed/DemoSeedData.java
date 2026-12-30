package com.saasbase.seed;

import java.util.List;
import java.util.Map;

/**
 * 演示种子数据（仅用于本地演示与自动化测试；生产部署应设置 app.demo.seed-on-startup=false 并移除 /api/platform/demo-info）。
 * 密码明文只在这里出现：导览页展示演示账号用；数据库里存的是 Argon2id 哈希。
 */
public final class DemoSeedData {

    public record SeedUser(String name, String email, String phone, String password, String role) {
    }

    public record SeedBooking(String title, String note, String ownerEmail, String status) {
    }

    public static final Map<String, List<SeedUser>> USERS = Map.of(
            "shop-a", List.of(
                    new SeedUser("张伟", "zhang@demo.local", "13800000001", "demo1234", "owner"),
                    new SeedUser("李娜", "li@demo.local", "13800000002", "demo1234", "member")),
            "shop-b", List.of(
                    // 与 A 店同一个邮箱、不同密码：唯一键是 (tenant_id, email)
                    new SeedUser("张伟", "zhang@demo.local", "13800000001", "gym5678", "owner"),
                    new SeedUser("王芳", "wang@demo.local", "13800000002", "gym5678", "member")),
            "shop-c", List.of(
                    new SeedUser("陈默", "chen@demo.local", "13800000003", "coffee123", "owner")));

    /** 按租户顺序 A -> B -> C 依次插入，干净库上预约 id 固定为 1..6 */
    public static final Map<String, List<SeedBooking>> BOOKINGS = Map.of(
            "shop-a", List.of(
                    new SeedBooking("剪发 + 洗护", "周六上午到店，张伟", "zhang@demo.local", "confirmed"),
                    new SeedBooking("染发咨询", "想试冷棕色，先咨询", "li@demo.local", "pending")),
            "shop-b", List.of(
                    new SeedBooking("力量训练体验课", "周一下午，张伟", "zhang@demo.local", "confirmed"),
                    new SeedBooking("体测 + 训练计划", "王芳的入门体测", "wang@demo.local", "pending")),
            "shop-c", List.of(
                    new SeedBooking("手冲吧台体验", "周四 10:30，陈默", "chen@demo.local", "confirmed"),
                    new SeedBooking("挂耳礼盒预订", "周末自提，陈默", "chen@demo.local", "pending")));

    /** 越权测试预填：每个租户指向另一家租户的种子预约 id */
    public static final Map<String, Long> FOREIGN_BOOKING_ID = Map.of(
            "shop-a", 3L,  // B 店的预约
            "shop-b", 1L,  // A 店的预约
            "shop-c", 1L); // A 店的预约

    /** 导览页展示用：各租户的种子预约 id */
    public static final Map<String, List<Long>> SEED_BOOKING_IDS = Map.of(
            "shop-a", List.of(1L, 2L),
            "shop-b", List.of(3L, 4L),
            "shop-c", List.of(5L, 6L));

    private DemoSeedData() {
    }
}
