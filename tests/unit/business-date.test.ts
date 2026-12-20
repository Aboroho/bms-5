import { describe, expect, it } from "vitest";
import { businessDate, businessDayRange, parseBusinessDate } from "@/shared/utilities/business-date";

describe("Bangladesh business dates", () => {
  it("maps one selected date to a half-open UTC interval for Dhaka midnight", () => {
    const range = businessDayRange("2026-12-19", "2026-12-19");
    expect(range.startUtc.toISOString()).toBe("2026-12-18T18:00:00.000Z");
    expect(range.endUtcExclusive.toISOString()).toBe("2026-12-19T18:00:00.000Z");
    expect(businessDate(range.startUtc)).toBe("2026-12-19");
    expect(businessDate(new Date(range.endUtcExclusive.getTime() - 1))).toBe("2026-12-19");
  });

  it("rejects impossible dates and reversed ranges", () => {
    expect(() => parseBusinessDate("2026-02-30")).toThrow(RangeError);
    expect(() => businessDayRange("2026-12-20", "2026-12-19")).toThrow(RangeError);
  });
});
