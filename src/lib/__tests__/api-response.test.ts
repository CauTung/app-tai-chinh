import { describe, expect, it } from "vitest";
import { ApiError, parseDateParam, parseMonthParam } from "../api-response";

describe("api-response param parsers", () => {
  it("parses valid YYYY-MM month and rejects malformed values", () => {
    expect(parseMonthParam("2026-12", "2026-01")).toBe("2026-12");
    expect(parseMonthParam(null, "2026-01")).toBe("2026-01");
    expect(() => parseMonthParam("2026-13", "2026-01")).toThrow(ApiError);
    expect(() => parseMonthParam("2026-1", "2026-01")).toThrow(ApiError);
  });

  it("parses valid calendar dates and rejects non-existent calendar days", () => {
    expect(parseDateParam("2026-12-26")).toBe("2026-12-26");
    expect(parseDateParam("2024-02-29")).toBe("2024-02-29");
    expect(() => parseDateParam("")).toThrow(ApiError);
    expect(() => parseDateParam("2026-02-30")).toThrow(ApiError);
    expect(() => parseDateParam("not-a-date")).toThrow(ApiError);
  });
});
