export const BUSINESS_TIME_ZONE = "Asia/Dhaka";

export function businessDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Parse a date-only input at UTC noon, avoiding implicit local-time shifts. */
export function parseBusinessDate(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new RangeError("Use a YYYY-MM-DD business date.");
  const parsed = new Date(`${value}T12:00:00.000Z`);
  if (businessDate(parsed) !== value) throw new RangeError("The business date is invalid.");
  return parsed;
}

export function isFutureBusinessDate(value: string, now = new Date()): boolean {
  return value > businessDate(now);
}

export function assertNewHoldUntil(value: string, now = new Date()): Date {
  if (!isFutureBusinessDate(value, now)) throw new RangeError("Hold until must be a future Bangladesh business date.");
  return parseBusinessDate(value);
}

export function businessDayRange(from: string, through: string): { startUtc: Date; endUtcExclusive: Date } {
  if (from > through) throw new RangeError("The start date must be on or before the end date.");
  parseBusinessDate(from);
  parseBusinessDate(through);
  // Dhaka is UTC+06:00 and does not observe daylight-saving time.
  const startUtc = new Date(`${from}T00:00:00+06:00`);
  const endLocal = new Date(`${through}T00:00:00+06:00`);
  endLocal.setUTCDate(endLocal.getUTCDate() + 1);
  return { startUtc, endUtcExclusive: endLocal };
}
