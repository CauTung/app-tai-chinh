import { describe, expect, it } from "vitest";
import {
  DEFAULT_THEME_ID,
  getThemeInitScript,
  getThemePreset,
  getThemeSettingKey,
  isValidThemeId,
  resolveThemeId,
  THEME_IDS,
  THEME_PRESETS,
  THEME_STORAGE_KEY,
} from "../theme";

describe("theme presets and helpers", () => {
  it("exposes 10 unique mood themes including 6 light and 4 dark/cosmic presets", () => {
    expect(THEME_IDS).toHaveLength(10);
    expect(THEME_PRESETS).toHaveLength(10);
    expect(new Set(THEME_PRESETS.map((p) => p.id)).size).toBe(10);

    const lightThemes = THEME_PRESETS.filter((p) => p.mode === "light");
    const darkThemes = THEME_PRESETS.filter((p) => p.mode === "dark");
    const cosmicThemes = THEME_PRESETS.filter((p) => p.atmosphere === "cosmic");
    expect(lightThemes).toHaveLength(6);
    expect(darkThemes).toHaveLength(4);
    expect(darkThemes.map((p) => p.id)).toEqual(["midnight", "plum", "galaxy", "nebula"]);
    expect(cosmicThemes.map((p) => p.id)).toEqual(["galaxy", "nebula"]);
    for (const preset of cosmicThemes) {
      expect(preset.swatches.previewBg).toBeTruthy();
    }
  });

  it("validates and resolves theme ids safely with teal fallback", () => {
    for (const id of THEME_IDS) {
      expect(isValidThemeId(id)).toBe(true);
      expect(resolveThemeId(id)).toBe(id);
      expect(getThemePreset(id).id).toBe(id);
    }

    expect(isValidThemeId("unknown")).toBe(false);
    expect(isValidThemeId("")).toBe(false);
    expect(isValidThemeId(null)).toBe(false);
    expect(isValidThemeId(123)).toBe(false);

    expect(resolveThemeId("unknown")).toBe(DEFAULT_THEME_ID);
    expect(resolveThemeId(undefined)).toBe(DEFAULT_THEME_ID);
    expect(resolveThemeId(null)).toBe(DEFAULT_THEME_ID);
  });

  it("formats isolated per-user app_settings keys", () => {
    expect(getThemeSettingKey(1)).toBe("user_theme:1");
    expect(getThemeSettingKey(2)).toBe("user_theme:2");
    expect(getThemeSettingKey(1)).not.toBe(getThemeSettingKey(2));
  });

  it("generates a self-contained FOUC-prevention init script referencing storage key and all presets", () => {
    const script = getThemeInitScript();
    expect(script).toContain(THEME_STORAGE_KEY);
    expect(script).toContain("dataset.theme");
    expect(script).toContain("dataset.themeMode");
    expect(script).toContain('meta[name="color-scheme"]');
    expect(script).toContain('meta[name="theme-color"]');
    for (const id of THEME_IDS) {
      expect(script).toContain(`"${id}"`);
    }
  });
});
