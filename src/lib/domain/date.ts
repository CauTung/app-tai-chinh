const TIMEZONE = process.env.APP_TIMEZONE || "Asia/Ho_Chi_Minh";

function getVNParts(date: Date = new Date()): { year: number; month: number; day: number } {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = fmt.formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
  };
}

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Returns today's date in Asia/Ho_Chi_Minh as YYYY-MM-DD. */
export function getTodayVN(now: Date = new Date()): string {
  const { year, month, day } = getVNParts(now);
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/** Returns current month in Asia/Ho_Chi_Minh as YYYY-MM. */
export function getCurrentMonthVN(now: Date = new Date()): string {
  const { year, month } = getVNParts(now);
  return `${year}-${pad2(month)}`;
}

/** Parses YYYY-MM into { year, month (1..12) }. */
export function parseYearMonth(ym: string): { year: number; month: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!match) {
    throw new Error(`Invalid month format: ${ym}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    throw new Error(`Invalid month number: ${ym}`);
  }
  return { year, month };
}

/** Parses YYYY-MM-DD into { year, month (1..12), day (1..31) }. */
export function parseDateYMD(ymd: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) {
    throw new Error(`Invalid date format: ${ymd}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    throw new Error(`Invalid date values: ${ymd}`);
  }
  const maxDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day > maxDay) {
    throw new Error(`Invalid calendar day for month: ${ymd}`);
  }
  return { year, month, day };
}

/** Converts YYYY-MM to YYYY-MM-01. */
export function toMonthStart(ym: string): string {
  const { year, month } = parseYearMonth(ym);
  return `${year}-${pad2(month)}-01`;
}

/** Returns the previous YYYY-MM. */
export function getPrevMonth(ym: string): string {
  const { year, month } = parseYearMonth(ym);
  if (month === 1) return `${year - 1}-12`;
  return `${year}-${pad2(month - 1)}`;
}

/** Returns the next YYYY-MM. */
export function getNextMonth(ym: string): string {
  const { year, month } = parseYearMonth(ym);
  if (month === 12) return `${year + 1}-01`;
  return `${year}-${pad2(month + 1)}`;
}

/** Returns YYYY-MM-01 after adding `offset` months to (year, month). */
export function addMonthsFirstDay(year: number, month: number, offset: number): string {
  const totalMonths = year * 12 + (month - 1) + offset;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (totalMonths % 12) + 1;
  return `${nextYear}-${pad2(nextMonth)}-01`;
}

/**
 * Advances a due date by `intervalMonths`, snapping day to `dayOfMonth`
 * (clamped to the last day of the target month).
 */
export function addMonthsToDate(
  dateStr: string,
  intervalMonths: number,
  dayOfMonth?: number
): string {
  const { year, month, day } = parseDateYMD(dateStr);
  const totalMonths = year * 12 + (month - 1) + intervalMonths;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const maxDayInMonth = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const targetDay = Math.min(dayOfMonth ?? day, maxDayInMonth);
  return `${targetYear}-${pad2(targetMonth)}-${pad2(targetDay)}`;
}

/** Returns inclusive [startDate, endDate] for a YYYY-MM string. */
export function getMonthDateRange(ym: string): { start: string; end: string } {
  const { year, month } = parseYearMonth(ym);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    start: `${year}-${pad2(month)}-01`,
    end: `${year}-${pad2(month)}-${pad2(lastDay)}`,
  };
}

/** Formats a Date or ISO timestamp in +07:00 ISO-8601 format. */
export function formatISOOffsetVN(input: Date | string): string {
  const date = typeof input === "string" ? new Date(input) : input;
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  const hour = parts.hour === "24" ? "00" : parts.hour;
  return `${parts.year}-${parts.month}-${parts.day}T${hour}:${parts.minute}:${parts.second}+07:00`;
}

/** Formats a VND integer amount with dot thousands separator, e.g. 1.250.000 đ. */
export function formatVND(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(Math.round(amount));
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}${formatted} đ`;
}

/** Compact VND formatter for dashboard badges/charts (e.g. 12,5tr / 250k). */
export function formatCompactVND(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(Math.round(amount));
  if (abs >= 1_000_000) {
    const tr = abs / 1_000_000;
    const text = Number.isInteger(tr) ? String(tr) : tr.toFixed(1).replace(".", ",");
    return `${sign}${text}tr`;
  }
  if (abs >= 1_000) {
    const k = Math.round(abs / 1_000);
    return `${sign}${k}k`;
  }
  return `${sign}${abs}đ`;
}
