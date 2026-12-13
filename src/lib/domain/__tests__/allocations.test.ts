import { describe, expect, it } from "vitest";
import { buildAllocations } from "../allocations";

describe("buildAllocations (Zero-Drift Rounding)", () => {
  it("returns empty allocations for transfer transactions", () => {
    const rows = buildAllocations({
      txnDate: "2026-12-13",
      type: "transfer",
      entity: "family",
      amount: 5000000,
      amortizeMonths: 1,
    });
    expect(rows).toEqual([]);
  });

  it("allocates single-entity, single-month transaction cleanly", () => {
    const rows = buildAllocations({
      txnDate: "2026-12-13",
      type: "expense",
      entity: "family",
      amount: 185000,
      amortizeMonths: 1,
    });
    expect(rows).toEqual([
      {
        targetMonth: "2026-12-01",
        entity: "family",
        allocatedAmount: 185000,
        pctApplied: 100,
      },
    ]);
  });

  it("splits shared 65/35 electricity bill accurately", () => {
    const rows = buildAllocations(
      {
        txnDate: "2026-12-13",
        type: "expense",
        entity: "shared",
        amount: 3000000,
        amortizeMonths: 1,
      },
      { shop1Pct: 0, shop2Pct: 65, familyPct: 35 }
    );
    expect(rows).toEqual([
      { targetMonth: "2026-12-01", entity: "shop2", allocatedAmount: 1950000, pctApplied: 65 },
      { targetMonth: "2026-12-01", entity: "family", allocatedAmount: 1050000, pctApplied: 35 },
    ]);
  });

  it("assigns remainder to the first month when amortizing across multiple months", () => {
    const rows = buildAllocations({
      txnDate: "2026-11-15",
      type: "expense",
      entity: "shop1",
      amount: 10000000,
      amortizeMonths: 3,
    });
    expect(rows).toEqual([
      { targetMonth: "2026-11-01", entity: "shop1", allocatedAmount: 3333334, pctApplied: 100 },
      { targetMonth: "2026-12-01", entity: "shop1", allocatedAmount: 3333333, pctApplied: 100 },
      { targetMonth: "2027-01-01", entity: "shop1", allocatedAmount: 3333333, pctApplied: 100 },
    ]);
    const total = rows.reduce((s, r) => s + r.allocatedAmount, 0);
    expect(total).toBe(10000000);
  });

  it("handles year rollover across 6 months", () => {
    const rows = buildAllocations({
      txnDate: "2026-10-20",
      type: "expense",
      entity: "shop2",
      amount: 6000000,
      amortizeMonths: 6,
    });
    expect(rows.map((r) => r.targetMonth)).toEqual([
      "2026-10-01",
      "2026-11-01",
      "2026-12-01",
      "2027-01-01",
      "2027-02-01",
      "2027-03-01",
    ]);
  });

  it("preserves exact sum invariant across tricky odd amounts, 3-way splits, and amortizations", () => {
    const amounts = [1, 3, 7, 100, 333333, 999999, 10000001, 19999999];
    const monthsList = [1, 2, 3, 6, 7, 12, 24];
    const rules = [
      { shop1Pct: 0, shop2Pct: 65, familyPct: 35 },
      { shop1Pct: 33, shop2Pct: 34, familyPct: 33 },
      { shop1Pct: 20, shop2Pct: 80, familyPct: 0 },
    ];

    for (const amount of amounts) {
      for (const amortizeMonths of monthsList) {
        for (const rule of rules) {
          const rows = buildAllocations(
            {
              txnDate: "2026-12-13",
              type: "expense",
              entity: "shared",
              amount,
              amortizeMonths,
            },
            rule
          );
          const sum = rows.reduce((acc, r) => acc + r.allocatedAmount, 0);
          expect(sum).toBe(amount);
          for (const r of rows) {
            expect(r.allocatedAmount).toBeGreaterThan(0);
            expect(r.targetMonth.endsWith("-01")).toBe(true);
          }
        }
      }
    }
  });
});
