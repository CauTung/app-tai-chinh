import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { loadLocalEnv } from "./env";

async function main() {
  loadLocalEnv();
  const { db, pool } = await import("./index");
  const { appSettings, users, categories, allocationRules, recurringRules } = await import(
    "./schema"
  );

  // 1. Default app settings
  const settingsData = [
    { key: "babysitter_base_fee", value: "50000" },
    { key: "babysitter_meal_fee", value: "30000" },
  ];
  for (const s of settingsData) {
    await db
      .insert(appSettings)
      .values(s)
      .onConflictDoNothing({ target: appSettings.key });
  }

  // 2. Fixed 2 user accounts
  const husbandPass = process.env.DEFAULT_HUSBAND_PASSWORD || "123456";
  const wifePass = process.env.DEFAULT_WIFE_PASSWORD || "123456";

  const husbandHash = await bcrypt.hash(husbandPass, 10);
  const wifeHash = await bcrypt.hash(wifePass, 10);

  await db
    .insert(users)
    .values([
      {
        username: "husband",
        displayName: "Chồng",
        passwordHash: husbandHash,
        role: "husband",
        defaultEntity: "family",
      },
      {
        username: "wife",
        displayName: "Vợ",
        passwordHash: wifeHash,
        role: "wife",
        defaultEntity: "family",
      },
    ])
    .onConflictDoNothing({ target: users.username });

  // 3. Smart categories
  const categorySeed = [
    // A. Income
    {
      slug: "shop_revenue",
      name: "Doanh thu tiệm",
      icon: "store",
      type: "income" as const,
      defaultEntity: "shop1" as const,
      askShopPicker: true,
      defaultAmortizeMonths: 1,
      sortOrder: 10,
    },
    {
      slug: "office_salary",
      name: "Lương văn phòng",
      icon: "briefcase",
      type: "income" as const,
      defaultEntity: "family" as const,
      askShopPicker: false,
      defaultAmortizeMonths: 1,
      sortOrder: 20,
    },
    {
      slug: "other_income",
      name: "Thu nhập khác / Thưởng",
      icon: "sparkles",
      type: "income" as const,
      defaultEntity: "family" as const,
      askShopPicker: false,
      defaultAmortizeMonths: 1,
      sortOrder: 30,
    },

    // B. Family expense
    {
      slug: "groceries",
      name: "Ăn uống & Đi chợ",
      icon: "utensils",
      type: "expense" as const,
      defaultEntity: "family" as const,
      askShopPicker: false,
      defaultAmortizeMonths: 1,
      sortOrder: 100,
    },
    {
      slug: "kids",
      name: "Con cái",
      icon: "baby",
      type: "expense" as const,
      defaultEntity: "family" as const,
      askShopPicker: false,
      defaultAmortizeMonths: 1,
      sortOrder: 110,
    },
    {
      slug: "transport",
      name: "Xăng xe & Đi lại",
      icon: "fuel",
      type: "expense" as const,
      defaultEntity: "family" as const,
      askShopPicker: false,
      defaultAmortizeMonths: 1,
      sortOrder: 130,
    },
    {
      slug: "shopping",
      name: "Mua sắm & Cá nhân",
      icon: "shopping-bag",
      type: "expense" as const,
      defaultEntity: "family" as const,
      askShopPicker: false,
      defaultAmortizeMonths: 1,
      sortOrder: 140,
    },
    {
      slug: "medical",
      name: "Y tế & Thuốc men",
      icon: "heart-pulse",
      type: "expense" as const,
      defaultEntity: "family" as const,
      askShopPicker: false,
      defaultAmortizeMonths: 1,
      sortOrder: 150,
    },
    {
      slug: "gifts",
      name: "Hiếu hỷ & Biếu tặng",
      icon: "gift",
      type: "expense" as const,
      defaultEntity: "family" as const,
      askShopPicker: false,
      defaultAmortizeMonths: 1,
      sortOrder: 160,
    },
    {
      slug: "family_other",
      name: "Chi tiêu nhà khác",
      icon: "ellipsis",
      type: "expense" as const,
      defaultEntity: "family" as const,
      askShopPicker: false,
      defaultAmortizeMonths: 1,
      sortOrder: 170,
    },

    // C. Shared expense (T1 + Family)
    {
      slug: "shared_utilities",
      name: "Điện nước chung",
      icon: "zap",
      type: "expense" as const,
      defaultEntity: "shared" as const,
      askShopPicker: false,
      defaultAmortizeMonths: 1,
      sortOrder: 200,
    },
    {
      slug: "shared_supplies",
      name: "Đồ dùng & Tiêu hao chung",
      icon: "scroll-text",
      type: "expense" as const,
      defaultEntity: "shared" as const,
      askShopPicker: false,
      defaultAmortizeMonths: 1,
      sortOrder: 210,
    },
    {
      slug: "shared_laundry",
      name: "Giặt giũ chung",
      icon: "shirt",
      type: "expense" as const,
      defaultEntity: "shared" as const,
      askShopPicker: false,
      defaultAmortizeMonths: 1,
      sortOrder: 220,
    },
    {
      slug: "shared_internet",
      name: "Internet & Mạng chung",
      icon: "wifi",
      type: "expense" as const,
      defaultEntity: "shared" as const,
      askShopPicker: false,
      defaultAmortizeMonths: 1,
      sortOrder: 230,
    },
    {
      slug: "shared_rent",
      name: "Tiền thuê nhà (T1 + Nhà)",
      icon: "home",
      type: "expense" as const,
      defaultEntity: "shared" as const,
      askShopPicker: false,
      defaultAmortizeMonths: 3,
      sortOrder: 240,
    },
    {
      slug: "shared_other",
      name: "Chi phí chung khác",
      icon: "ellipsis",
      type: "expense" as const,
      defaultEntity: "shared" as const,
      askShopPicker: false,
      defaultAmortizeMonths: 1,
      sortOrder: 250,
    },

    // D. Shop expenses
    {
      slug: "shop2_rent",
      name: "Tiền nhà Tiệm 2",
      icon: "building-2",
      type: "expense" as const,
      defaultEntity: "shop2" as const,
      askShopPicker: false,
      defaultAmortizeMonths: 2,
      sortOrder: 300,
    },
    {
      slug: "shop2_staff",
      name: "Lương & Hoa hồng NV",
      icon: "users",
      type: "expense" as const,
      defaultEntity: "shop2" as const,
      askShopPicker: false,
      defaultAmortizeMonths: 1,
      sortOrder: 310,
    },
    {
      slug: "shop2_utilities",
      name: "Điện nước & Mạng Tiệm 2",
      icon: "plug",
      type: "expense" as const,
      defaultEntity: "shop2" as const,
      askShopPicker: false,
      defaultAmortizeMonths: 1,
      sortOrder: 320,
    },
    {
      slug: "nail_supplies",
      name: "Vật tư Móng",
      icon: "hand",
      type: "expense" as const,
      defaultEntity: "shop1" as const,
      askShopPicker: true,
      defaultAmortizeMonths: 1,
      sortOrder: 330,
    },
    {
      slug: "lash_supplies",
      name: "Vật tư Mi",
      icon: "eye",
      type: "expense" as const,
      defaultEntity: "shop1" as const,
      askShopPicker: true,
      defaultAmortizeMonths: 1,
      sortOrder: 340,
    },
    {
      slug: "wash_supplies",
      name: "Vật tư Gội",
      icon: "droplets",
      type: "expense" as const,
      defaultEntity: "shop1" as const,
      askShopPicker: true,
      defaultAmortizeMonths: 1,
      sortOrder: 350,
    },
    {
      slug: "shop_marketing",
      name: "Quảng cáo & Khuyến mãi",
      icon: "megaphone",
      type: "expense" as const,
      defaultEntity: "shop1" as const,
      askShopPicker: true,
      defaultAmortizeMonths: 1,
      sortOrder: 360,
    },
    {
      slug: "shop_maintenance",
      name: "Sửa chữa & Máy móc tiệm",
      icon: "wrench",
      type: "expense" as const,
      defaultEntity: "shop1" as const,
      askShopPicker: true,
      defaultAmortizeMonths: 1,
      sortOrder: 370,
    },
    {
      slug: "shop_other",
      name: "Chi phí tiệm khác",
      icon: "receipt",
      type: "expense" as const,
      defaultEntity: "shop1" as const,
      askShopPicker: true,
      defaultAmortizeMonths: 1,
      sortOrder: 380,
    },
  ];

  for (const cat of categorySeed) {
    await db
      .insert(categories)
      .values(cat)
      .onConflictDoNothing({ target: categories.slug });
  }

  const allCats = await db.select().from(categories);
  const catBySlug = new Map(allCats.map((c) => [c.slug, c]));

  // 4. Allocation rules for shared categories (Tiệm 1 tại nhà + Gia đình)
  const sharedRules: Array<{ slug: string; shop1Pct: number; shop2Pct: number; familyPct: number }> = [
    { slug: "shared_utilities", shop1Pct: 65, shop2Pct: 0, familyPct: 35 },
    { slug: "shared_supplies", shop1Pct: 80, shop2Pct: 0, familyPct: 20 },
    { slug: "shared_laundry", shop1Pct: 80, shop2Pct: 0, familyPct: 20 },
    { slug: "shared_internet", shop1Pct: 50, shop2Pct: 0, familyPct: 50 },
    { slug: "shared_rent", shop1Pct: 70, shop2Pct: 0, familyPct: 30 },
    { slug: "shared_other", shop1Pct: 50, shop2Pct: 0, familyPct: 50 },
  ];

  for (const rule of sharedRules) {
    const cat = catBySlug.get(rule.slug);
    if (!cat) continue;
    await db
      .insert(allocationRules)
      .values({
        categoryId: cat.id,
        shop1Pct: rule.shop1Pct,
        shop2Pct: rule.shop2Pct,
        familyPct: rule.familyPct,
      })
      .onConflictDoNothing({ target: allocationRules.categoryId });
  }

  // 5. Default recurring rules (idempotent by name)
  const existingRecurring = await db.select().from(recurringRules);
  const existingNames = new Set(existingRecurring.map((r) => r.name));

  const recurringSeed = [
    {
      name: "Lương văn phòng hàng tháng",
      type: "income" as const,
      entity: "family" as const,
      slug: "office_salary",
      amount: 25000000,
      paymentMethod: "bank" as const,
      intervalMonths: 1,
      amortizeMonths: 1,
      dayOfMonth: 10,
      nextDueDate: "2027-01-10",
    },
    {
      name: "Tiền nhà Tiệm 2 (2 tháng/lần)",
      type: "expense" as const,
      entity: "shop2" as const,
      slug: "shop2_rent",
      amount: 10000000,
      paymentMethod: "bank" as const,
      intervalMonths: 2,
      amortizeMonths: 2,
      dayOfMonth: 1,
      nextDueDate: "2027-01-01",
    },
    {
      name: "Lương + Hoa hồng NV Tiệm 2",
      type: "expense" as const,
      entity: "shop2" as const,
      slug: "shop2_staff",
      amount: 8000000,
      paymentMethod: "bank" as const,
      intervalMonths: 1,
      amortizeMonths: 1,
      dayOfMonth: 5,
      nextDueDate: "2027-01-05",
    },
    {
      name: "Tiền thuê nhà Tiệm 1 + Nhà (3 tháng/lần)",
      type: "expense" as const,
      entity: "shared" as const,
      slug: "shared_rent",
      amount: 27000000,
      paymentMethod: "bank" as const,
      intervalMonths: 3,
      amortizeMonths: 3,
      dayOfMonth: 1,
      nextDueDate: "2027-01-01",
    },
    {
      name: "Học phí mẫu giáo con trai",
      type: "expense" as const,
      entity: "family" as const,
      slug: "kids",
      amount: 3500000,
      paymentMethod: "bank" as const,
      intervalMonths: 1,
      amortizeMonths: 1,
      dayOfMonth: 5,
      nextDueDate: "2027-01-05",
    },
    {
      name: "Đón & trông con tối hàng tháng",
      type: "expense" as const,
      entity: "family" as const,
      slug: "kids",
      amount: 3000000,
      paymentMethod: "bank" as const,
      intervalMonths: 1,
      amortizeMonths: 1,
      dayOfMonth: 10,
      nextDueDate: "2027-01-10",
    },
  ];

  for (const r of recurringSeed) {
    if (existingNames.has(r.name)) continue;
    const cat = catBySlug.get(r.slug);
    if (!cat) continue;
    await db.insert(recurringRules).values({
      name: r.name,
      type: r.type,
      entity: r.entity,
      categoryId: cat.id,
      amount: r.amount,
      paymentMethod: r.paymentMethod,
      intervalMonths: r.intervalMonths,
      amortizeMonths: r.amortizeMonths,
      dayOfMonth: r.dayOfMonth,
      nextDueDate: r.nextDueDate,
    });
  }

  // Ensure default passwords exist if users were already seeded? No, keep existing user passwords untouched.
  const countUsers = await db.select().from(users).where(eq(users.username, "husband"));
  console.log(`Database seeded successfully. Users ready: ${countUsers.length > 0 ? "OK" : "MISSING"}`);
  await pool.end();
}

main().catch((err) => {
  console.error("Failed to seed database:", err);
  process.exit(1);
});
