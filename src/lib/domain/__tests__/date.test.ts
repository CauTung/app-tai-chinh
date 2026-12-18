import { describe, expect, it } from "vitest";
import {
  addMonthsFirstDay,
  addMonthsToDate,
  formatVND,
  getNextMonth,
  getPrevMonth,
  parseDateYMD,
} from "../date";

describe("date domain helpers", () => {
  it("computes prev and next months across year boundaries", () => {
    expect(getPrevMonth("2026-01")).toBe("2025-12");
    expect(getNextMonth("2026-12")).toBe("2027-01");
  });

  it("computes first day of month offsets cleanly", () => {
    expect(addMonthsFirstDay(2026, 11, 0)).toBe("2026-11-01");
    expect(addMonthsFirstDay(2026, 11, 2)).toBe("2027-01-01");
  });

  it("advances recurring due dates while clamping end-of-month", () => {
    expect(addMonthsToDate("2026-12-05", 2, 5)).toBe("2027-02-05");
    expect(addMonthsToDate("2026-01-31", 1, 31)).toBe("2026-02-28");
  });

  it("formats VND integers cleanly", () => {
    expect(formatVND(1250000)).toBe("1.250.000 đ");
    expect(formatVND(-50000)).toBe("-50.000 đ");
  });

  it("rejects invalid calendar dates like Feb 31", () => {
    expect(() => parseDateYMD("2026-02-31")).toThrow();
    expect(parseDateYMD("2024-02-29")).toEqual({ year: 2024, month: 2, day: 29 });
  });
});
