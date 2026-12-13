import { describe, expect, it } from "vitest";
import { calculateReserveFund } from "../reserve-fund";

describe("calculateReserveFund", () => {
  const sampleRules = [
    {
      id: 2,
      name: "Tiền nhà Tiệm 2 (2 tháng/lần)",
      type: "expense" as const,
      amount: 10000000,
      intervalMonths: 2,
      nextDueDate: "2027-01-05",
      isActive: true,
    },
    {
      id: 1,
      name: "Lương văn phòng",
      type: "income" as const,
      amount: 18000000,
      intervalMonths: 1,
      nextDueDate: "2027-01-05",
      isActive: true,
    },
    {
      id: 3,
      name: "Chi phí hàng tháng",
      type: "expense" as const,
      amount: 9000000,
      intervalMonths: 1,
      nextDueDate: "2027-01-01",
      isActive: true,
    },
  ];

  it("matches spec example: 2-month rent due next month reserves 50%", () => {
    const res = calculateReserveFund(sampleRules, "2026-12");
    expect(res.total_required).toBe(5000000);
    expect(res.items).toHaveLength(1);
    expect(res.items[0]).toEqual({
      recurring_rule_id: 2,
      name: "Tiền nhà Tiệm 2 (2 tháng/lần)",
      full_amount: 10000000,
      next_due_date: "2027-01-05",
      reserved_so_far: 5000000,
    });
  });

  it("computes 3-month cycle reserve for Tiệm 1 + Nhà across months", () => {
    const threeMonthRule = [
      {
        id: 4,
        name: "Tiền thuê nhà Tiệm 1 + Nhà (3 tháng/lần)",
        type: "expense" as const,
        amount: 27000000,
        intervalMonths: 3,
        nextDueDate: "2027-04-01",
        isActive: true,
      },
    ];

    expect(calculateReserveFund(threeMonthRule, "2027-01").total_required).toBe(0);
    expect(calculateReserveFund(threeMonthRule, "2027-02").total_required).toBe(9000000);
    expect(calculateReserveFund(threeMonthRule, "2027-03").total_required).toBe(18000000);
    expect(calculateReserveFund(threeMonthRule, "2027-04").total_required).toBe(27000000);
  });

  it("requires 100% when due in current month or overdue", () => {
    expect(calculateReserveFund(sampleRules, "2027-01").total_required).toBe(10000000);
    expect(calculateReserveFund(sampleRules, "2027-02").total_required).toBe(10000000);
  });

  it("requires 0 when just paid and next due is full interval away", () => {
    expect(calculateReserveFund(sampleRules, "2026-11").total_required).toBe(0);
  });

  it("ignores inactive rules", () => {
    const res = calculateReserveFund(
      [{ ...sampleRules[0], isActive: false }],
      "2026-12"
    );
    expect(res.total_required).toBe(0);
    expect(res.items).toEqual([]);
  });
});
