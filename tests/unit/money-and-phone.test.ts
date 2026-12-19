import { describe, expect, it } from "vitest";
import { money, splitMoney } from "@/shared/domain/money";
import { normalizeBangladeshPhone } from "@/shared/utilities/bangladesh-phone";

describe("money and Bangladesh phone utilities", () => {
  it("uses decimal half-up rounding", () => {
    expect(money("1.005")).toBe("1.01");
    expect(money("-1.005")).toBe("-1.01");
  });
  it("assigns split rounding remainder to the retained part", () => {
    const [split, retained] = splitMoney("10.00", 1, 3);
    expect(split).toBe("3.33");
    expect(retained).toBe("6.67");
  });
  it("normalizes common BD formats without implying uniqueness", () => {
    expect(normalizeBangladeshPhone("+880 1712-345678")).toBe("01712345678");
    expect(normalizeBangladeshPhone("008801712345678")).toBe("01712345678");
    expect(normalizeBangladeshPhone("1712345678")).toBe("01712345678");
    expect(() => normalizeBangladeshPhone("01999")).toThrow(/valid Bangladesh/i);
  });
});
