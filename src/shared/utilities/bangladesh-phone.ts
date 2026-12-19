const BD_COUNTRY_CODE = "880";

/** Normalize common Bangladesh mobile formats to 01XXXXXXXXX. Phone values are not unique identifiers. */
export function normalizeBangladeshPhone(input: string): string {
  const compact = input.trim().replace(/[\s().-]/g, "");
  let digits = compact.replace(/\D/g, "");
  if (digits.startsWith(BD_COUNTRY_CODE)) digits = `0${digits.slice(BD_COUNTRY_CODE.length)}`;
  else if (digits.startsWith("00880")) digits = `0${digits.slice(5)}`;
  else if (digits.length === 10 && digits.startsWith("1")) digits = `0${digits}`;
  if (!/^01[3-9]\d{8}$/.test(digits)) throw new RangeError("Enter a valid Bangladesh mobile number.");
  return digits;
}

export function toInternationalBangladeshPhone(input: string): string {
  return `+88${normalizeBangladeshPhone(input)}`;
}
