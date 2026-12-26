"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { apiFetch } from "@/lib/client-api";
import {
  DEFAULT_THEME_ID,
  getThemePreset,
  isValidThemeId,
  resolveThemeId,
  THEME_STORAGE_KEY,
  type ThemeId,
} from "@/lib/theme";

interface ThemeContextValue {
  theme: ThemeId;
  applyThemeLocally: (nextTheme: ThemeId) => void;
  setTheme: (nextTheme: ThemeId) => Promise<{ ok: boolean; error?: string }>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const listeners = new Set<() => void>();
let currentClientTheme: ThemeId | null = null;

function applyThemeToDocument(themeId: ThemeId): void {
  if (typeof document === "undefined") return;
  const preset = getThemePreset(themeId);
  const root = document.documentElement;
  root.dataset.theme = preset.id;
  root.dataset.themeMode = preset.mode;

  const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
  if (colorSchemeMeta) {
    colorSchemeMeta.setAttribute("content", preset.mode);
  }

  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.setAttribute("content", preset.themeColor);
  }
}

function writeThemeStorage(themeId: ThemeId): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, themeId);
  } catch {
    // Ignore storage errors (private mode / blocked storage)
  }
}

function readInitialClientTheme(): ThemeId {
  if (typeof document !== "undefined") {
    const domTheme = document.documentElement.dataset.theme;
    if (isValidThemeId(domTheme)) return domTheme;
  }
  if (typeof window !== "undefined") {
    try {
      return resolveThemeId(window.localStorage.getItem(THEME_STORAGE_KEY));
    } catch {
      return DEFAULT_THEME_ID;
    }
  }
  return DEFAULT_THEME_ID;
}

function getClientThemeSnapshot(): ThemeId {
  if (currentClientTheme === null) {
    currentClientTheme = readInitialClientTheme();
  }
  return currentClientTheme;
}

function getServerThemeSnapshot(): ThemeId {
  return DEFAULT_THEME_ID;
}

function emitThemeChange(nextTheme: ThemeId, persistLocal = true): void {
  const resolved = resolveThemeId(nextTheme);
  currentClientTheme = resolved;
  applyThemeToDocument(resolved);
  if (persistLocal) {
    writeThemeStorage(resolved);
  }
  for (const listener of listeners) {
    listener();
  }
}

function subscribeTheme(onStoreChange: () => void): () => void {
  listeners.add(onStoreChange);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== THEME_STORAGE_KEY) return;
    const next = resolveThemeId(e.newValue);
    currentClientTheme = next;
    applyThemeToDocument(next);
    onStoreChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onStoreChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const theme = useSyncExternalStore(
    subscribeTheme,
    getClientThemeSnapshot,
    getServerThemeSnapshot
  );
  const hasSyncedFromServerRef = useRef(false);
  const userMutatedRef = useRef(false);

  // Keep DOM metadata in sync with current theme
  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  // Sync saved per-account theme from server when authenticated (outside /login)
  useEffect(() => {
    if (pathname === "/login") {
      hasSyncedFromServerRef.current = false;
      userMutatedRef.current = false;
      return;
    }
    if (hasSyncedFromServerRef.current) return;
    hasSyncedFromServerRef.current = true;

    let active = true;
    apiFetch<{ theme: string }>("/api/v1/settings/theme")
      .then((res) => {
        if (!active || userMutatedRef.current) return;
        emitThemeChange(resolveThemeId(res.theme), true);
      })
      .catch(() => {
        // Offline or unauthenticated — keep local theme silently
      });

    return () => {
      active = false;
    };
  }, [pathname]);

  const applyThemeLocally = useCallback((nextTheme: ThemeId) => {
    emitThemeChange(nextTheme, true);
  }, []);

  const setTheme = useCallback(
    async (nextTheme: ThemeId): Promise<{ ok: boolean; error?: string }> => {
      const resolved = resolveThemeId(nextTheme);
      userMutatedRef.current = true;
      emitThemeChange(resolved, true);

      try {
        await apiFetch<{ theme: ThemeId }>("/api/v1/settings/theme", {
          method: "PUT",
          body: JSON.stringify({ theme: resolved }),
        });
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Không thể đồng bộ màu lên máy chủ",
        };
      }
    },
    []
  );

  return (
    <ThemeContext.Provider value={{ theme, applyThemeLocally, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return ctx;
}
