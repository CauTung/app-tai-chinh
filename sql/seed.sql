BEGIN;

-- 0. Cấu hình mặc định
INSERT INTO app_settings (key, value) VALUES
    ('babysitter_base_fee', '50000'),
    ('babysitter_meal_fee', '30000')
ON CONFLICT (key) DO NOTHING;

-- 1. Tài khoản mặc định (sử dụng `npm run db:seed` để sinh bcrypt hash thật từ .env)
INSERT INTO users (username, display_name, password_hash, role, default_entity) VALUES
    ('husband', 'Chồng', '$2b$10$REPLACE_WITH_REAL_BCRYPT_HASH_HUSBAND', 'husband', 'family'),
    ('wife',    'Vợ',    '$2b$10$REPLACE_WITH_REAL_BCRYPT_HASH_WIFE',    'wife',    'family')
ON CONFLICT (username) DO NOTHING;

-- 2. Danh mục thông minh
INSERT INTO categories (slug, name, icon, type, default_entity, ask_shop_picker, default_amortize_months, sort_order) VALUES
    ('shop_revenue',       'Doanh thu tiệm',                   'store',          'income',  'shop1',  TRUE,  1, 10),
    ('office_salary',      'Lương văn phòng',                  'briefcase',      'income',  'family', FALSE, 1, 20),
    ('other_income',       'Thu nhập khác / Thưởng',           'sparkles',       'income',  'family', FALSE, 1, 30),

    ('groceries',          'Đi chợ & Ăn uống',                 'utensils',       'expense', 'family', FALSE, 1, 100),
    ('kids',               'Con cái (Học phí, sữa, bỉm)',      'baby',           'expense', 'family', FALSE, 1, 110),
    ('babysitter_evening', 'Đón & trông con tối',              'clock',          'expense', 'family', FALSE, 1, 120),
    ('transport',          'Xăng xe & Đi lại',                 'fuel',           'expense', 'family', FALSE, 1, 130),
    ('shopping',           'Mua sắm & Cá nhân',                'shopping-bag',   'expense', 'family', FALSE, 1, 140),
    ('medical',            'Y tế & Thuốc men',                 'heart-pulse',    'expense', 'family', FALSE, 1, 150),
    ('gifts',              'Hiếu hỷ & Biếu tặng',              'gift',           'expense', 'family', FALSE, 1, 160),
    ('family_other',       'Chi tiêu nhà khác',                'ellipsis',       'expense', 'family', FALSE, 1, 170),

    ('shared_utilities',   'Điện nước (T1 + Nhà)',             'zap',            'expense', 'shared', FALSE, 1, 200),
    ('shared_supplies',    'Khăn giấy & Đồ dùng chung',        'scroll-text',    'expense', 'shared', FALSE, 1, 210),
    ('shared_laundry',     'Giặt giũ (Khăn tiệm & đồ nhà)',    'shirt',          'expense', 'shared', FALSE, 1, 220),
    ('shared_internet',    'Internet & Mạng (T1 + Nhà)',       'wifi',           'expense', 'shared', FALSE, 1, 230),
    ('shared_rent',        'Tiền thuê nhà (Tầng 1 + 2)',       'home',           'expense', 'shared', FALSE, 3, 240),

    ('shop2_rent',         'Tiền nhà Tiệm 2',                  'building-2',     'expense', 'shop2',  FALSE, 2, 300),
    ('shop2_staff',        'Lương & Hoa hồng NV',              'users',          'expense', 'shop2',  FALSE, 1, 310),
    ('shop2_utilities',    'Điện nước & Mạng Tiệm 2',          'plug',           'expense', 'shop2',  FALSE, 1, 320),
    ('nail_supplies',      'Vật tư Móng (Gel, đá, phụ kiện)',  'hand',           'expense', 'shop1',  TRUE,  1, 330),
    ('lash_supplies',      'Vật tư Mi (Keo, mi, nhíp)',        'eye',            'expense', 'shop1',  TRUE,  1, 340),
    ('wash_supplies',      'Vật tư Gội (Dầu gội, xả, thảo dược)', 'droplets',    'expense', 'shop1',  TRUE,  1, 350),
    ('shop_marketing',     'Quảng cáo & Khuyến mãi',           'megaphone',      'expense', 'shop1',  TRUE,  1, 360),
    ('shop_maintenance',   'Sửa chữa & Máy móc tiệm',          'wrench',         'expense', 'shop1',  TRUE,  1, 370),
    ('shop_other',         'Chi phí tiệm khác',                'receipt',        'expense', 'shop1',  TRUE,  1, 380)
ON CONFLICT (slug) DO NOTHING;

-- 3. Tỷ lệ phân bổ mặc định cho giỏ 'shared' (Tiệm 1 tại nhà + Gia đình)
INSERT INTO allocation_rules (category_id, shop1_pct, shop2_pct, family_pct)
SELECT c.id, v.shop1_pct, v.shop2_pct, v.family_pct
FROM categories c
JOIN (VALUES
    ('shared_utilities', 65, 0, 35),
    ('shared_supplies',  80, 0, 20),
    ('shared_laundry',   80, 0, 20),
    ('shared_internet',  50, 0, 50),
    ('shared_rent',      50, 0, 50)
) AS v(slug, shop1_pct, shop2_pct, family_pct)
ON c.slug = v.slug
ON CONFLICT (category_id) DO NOTHING;

COMMIT;
