export const THEME_IDS = [
  "teal",
  "rose",
  "lavender",
  "peach",
  "matcha",
  "sky",
  "midnight",
  "plum",
  "galaxy",
  "nebula",
] as const;

export type ThemeId = (typeof THEME_IDS)[number];
export type ThemeMode = "light" | "dark";

export interface ThemePreset {
  id: ThemeId;
  name: string;
  mood: string;
  mode: ThemeMode;
  atmosphere?: "cosmic";
  themeColor: string;
  swatches: {
    page: string;
    surface: string;
    accent: string;
    soft: string;
    previewBg?: string;
  };
}

export const DEFAULT_THEME_ID: ThemeId = "teal";
export const THEME_STORAGE_KEY = "fam_theme";

export const THEME_PRESETS: readonly ThemePreset[] = [
  {
    id: "teal",
    name: "Xanh Ngọc",
    mood: "Thanh lịch · Mặc định",
    mode: "light",
    themeColor: "#0f766e",
    swatches: {
      page: "#f8fafc",
      surface: "#ffffff",
      accent: "#0f766e",
      soft: "#ccfbf1",
    },
  },
  {
    id: "rose",
    name: "Hồng Phấn",
    mood: "Ngọt ngào · Dịu dàng",
    mode: "light",
    themeColor: "#be185d",
    swatches: {
      page: "#fff7f9",
      surface: "#ffffff",
      accent: "#be185d",
      soft: "#ffe4ec",
    },
  },
  {
    id: "lavender",
    name: "Tím Lavender",
    mood: "Mộng mơ · Êm mắt",
    mode: "light",
    themeColor: "#6d28d9",
    swatches: {
      page: "#f7f5ff",
      surface: "#ffffff",
      accent: "#6d28d9",
      soft: "#ede9fe",
    },
  },
  {
    id: "peach",
    name: "Kem Đào",
    mood: "Ấm áp · Nhẹ nhàng",
    mode: "light",
    themeColor: "#c2410c",
    swatches: {
      page: "#fdf9f3",
      surface: "#ffffff",
      accent: "#c2410c",
      soft: "#ffedd5",
    },
  },
  {
    id: "matcha",
    name: "Xanh Matcha",
    mood: "Thư giãn · Tự nhiên",
    mode: "light",
    themeColor: "#2f6b3d",
    swatches: {
      page: "#f5faf6",
      surface: "#ffffff",
      accent: "#2f6b3d",
      soft: "#dcfce7",
    },
  },
  {
    id: "sky",
    name: "Xanh Biển",
    mood: "Tươi mới · Trong trẻo",
    mode: "light",
    themeColor: "#0369a1",
    swatches: {
      page: "#f4f9ff",
      surface: "#ffffff",
      accent: "#0369a1",
      soft: "#e0f2fe",
    },
  },
  {
    id: "midnight",
    name: "Đêm Đầy Sao",
    mood: "Tối dịu mắt · Chốt sổ tối",
    mode: "dark",
    themeColor: "#0b1120",
    swatches: {
      page: "#0b1120",
      surface: "#131c31",
      accent: "#2dd4bf",
      soft: "#1e2b45",
    },
  },
  {
    id: "plum",
    name: "Tím Hoàng Hôn",
    mood: "Tối sang trọng · Ấm áp",
    mode: "dark",
    themeColor: "#130e1c",
    swatches: {
      page: "#130e1c",
      surface: "#1d1629",
      accent: "#e879f9",
      soft: "#332747",
    },
  },
  {
    id: "galaxy",
    name: "Galaxy Mây Sao",
    mood: "Trời đêm · Sao vàng lấp lánh",
    mode: "dark",
    atmosphere: "cosmic",
    themeColor: "#03101a",
    swatches: {
      page: "#03101a",
      surface: "rgba(9, 31, 49, 0.9)",
      accent: "#f4b740",
      soft: "#22556e",
      previewBg:
        "radial-gradient(circle at 72% 24%, rgba(253, 230, 138, 0.92) 0 1px, transparent 1.6px), radial-gradient(circle at 86% 62%, rgba(252, 211, 77, 0.85) 0 1px, transparent 1.5px), radial-gradient(circle at 66% 78%, rgba(165, 243, 252, 0.8) 0 0.9px, transparent 1.4px), radial-gradient(ellipse at 30% 18%, rgba(56, 189, 248, 0.42), transparent 64%), radial-gradient(ellipse at 78% 28%, rgba(245, 176, 65, 0.34), transparent 58%), #03101a",
    },
  },
  {
    id: "nebula",
    name: "Galaxy Ngân Hà",
    mood: "Tím tinh vân · Xanh vũ trụ",
    mode: "dark",
    atmosphere: "cosmic",
    themeColor: "#09071a",
    swatches: {
      page: "#09071a",
      surface: "rgba(21, 16, 46, 0.9)",
      accent: "#a78bfa",
      soft: "#3a2a6b",
      previewBg:
        "radial-gradient(circle at 70% 24%, rgba(255, 255, 255, 0.88) 0 1px, transparent 1.5px), radial-gradient(circle at 86% 58%, rgba(244, 114, 182, 0.85) 0 1px, transparent 1.5px), radial-gradient(circle at 64% 78%, rgba(125, 211, 252, 0.82) 0 0.9px, transparent 1.4px), radial-gradient(ellipse at 28% 20%, rgba(139, 92, 246, 0.46), transparent 62%), radial-gradient(ellipse at 80% 72%, rgba(232, 121, 249, 0.32), transparent 58%), radial-gradient(ellipse at 52% 95%, rgba(56, 189, 248, 0.28), transparent 60%), #09071a",
    },
  },
] as const;

const THEME_MAP = new Map<ThemeId, ThemePreset>(THEME_PRESETS.map((p) => [p.id, p]));

export function isValidThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && THEME_MAP.has(value as ThemeId);
}

export function resolveThemeId(value: unknown): ThemeId {
  return isValidThemeId(value) ? value : DEFAULT_THEME_ID;
}

export function getThemePreset(id: ThemeId): ThemePreset {
  return THEME_MAP.get(id) ?? THEME_PRESETS[0];
}

export function getThemeSettingKey(userId: number): string {
  return `user_theme:${userId}`;
}

export function getThemeInitScript(): string {
  const metaMap: Record<ThemeId, { mode: ThemeMode; color: string }> = {} as Record<
    ThemeId,
    { mode: ThemeMode; color: string }
  >;
  for (const preset of THEME_PRESETS) {
    metaMap[preset.id] = { mode: preset.mode, color: preset.themeColor };
  }
  const serializedMap = JSON.stringify(metaMap);

  return `(function(){try{var m=${serializedMap};var k=${JSON.stringify(THEME_STORAGE_KEY)};var id=localStorage.getItem(k);if(!id||!Object.prototype.hasOwnProperty.call(m,id)){id=${JSON.stringify(DEFAULT_THEME_ID)};}var info=m[id];var r=document.documentElement;r.dataset.theme=id;r.dataset.themeMode=info.mode;var cs=document.querySelector('meta[name="color-scheme"]');if(cs){cs.setAttribute('content',info.mode);}var tc=document.querySelector('meta[name="theme-color"]');if(tc){tc.setAttribute('content',info.color);}}catch(e){}})();`;
}
