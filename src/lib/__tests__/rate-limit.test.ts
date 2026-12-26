import { beforeEach, describe, expect, it } from "vitest";
import {
  checkLoginRateLimit,
  clearLoginFailures,
  recordLoginFailure,
  resetAllLoginRateLimits,
} from "../rate-limit";

describe("login rate limiter", () => {
  beforeEach(() => {
    resetAllLoginRateLimits();
  });

  it("allows up to 8 failures and blocks the 9th attempt within window", () => {
    const key = "1.2.3.4:husband";
    const t0 = 1_700_000_000_000;

    for (let i = 0; i < 8; i++) {
      expect(checkLoginRateLimit(key, t0 + i * 1000).allowed).toBe(true);
      recordLoginFailure(key, t0 + i * 1000);
    }

    const blocked = checkLoginRateLimit(key, t0 + 9_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("resets limit after clearing failures on successful login", () => {
    const key = "1.2.3.4:wife";
    const t0 = 1_700_000_000_000;

    for (let i = 0; i < 8; i++) {
      recordLoginFailure(key, t0 + i * 1000);
    }
    expect(checkLoginRateLimit(key, t0 + 10_000).allowed).toBe(false);

    clearLoginFailures(key);
    expect(checkLoginRateLimit(key, t0 + 11_000).allowed).toBe(true);
  });

  it("expires old failures after the 15-minute sliding window", () => {
    const key = "5.6.7.8:wife";
    const t0 = 1_700_000_000_000;

    for (let i = 0; i < 8; i++) {
      recordLoginFailure(key, t0 + i * 1000);
    }
    expect(checkLoginRateLimit(key, t0 + 10_000).allowed).toBe(false);

    const afterWindow = t0 + 15 * 60 * 1000 + 1000;
    expect(checkLoginRateLimit(key, afterWindow).allowed).toBe(true);
  });
});
