import { decimal, money, type MoneyInput } from "@/shared/domain/money";

export interface ShippingTemplate { id: string; priority: number; districts: readonly string[]; charge: MoneyInput; upazilas?: Record<string, readonly string[]> }
export interface ShippingConfig {
  defaultCharge: MoneyInput;
  legacyDistrictCharges?: Record<string, MoneyInput>;
  templates?: readonly ShippingTemplate[];
  freeShippingThreshold?: MoneyInput | null;
  siteFreeShippingThreshold?: MoneyInput | null;
}
export interface ShippingAddress { district: string; upazila?: string | null }
export interface ShippingResult { charge: string; matchedTemplateId: string | null; freeShipping: boolean }

const aliases: Record<string, string> = { "chattagram": "chattogram", "comilla": "cumilla", "barisal": "barishal", "bogra": "bogura", "jessore": "jashore" };
export function normalizeDistrict(value: string): string {
  const normalized = value.trim().toLocaleLowerCase("en-BD").replace(/[.,]/g, "").replace(/\s+/g, " ");
  return aliases[normalized] ?? normalized;
}

export function calculateShipping(config: ShippingConfig, address: ShippingAddress, discountedSubtotal: MoneyInput): ShippingResult {
  if (!address.district.trim()) throw new RangeError("Select a delivery district.");
  let selected: ShippingTemplate | undefined;
  let charge: MoneyInput;
  const templates = [...(config.templates ?? [])].sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
  if (templates.length > 0) {
    const district = normalizeDistrict(address.district);
    selected = templates.find((template) => template.districts.some((candidate) => normalizeDistrict(candidate) === district));
    charge = selected?.charge ?? config.defaultCharge;
    if (selected && address.upazila?.trim()) {
      const canonicalUpazila = address.upazila.trim().toLocaleLowerCase("en-BD");
      const allowed = Object.entries(selected.upazilas ?? {}).find(([configuredDistrict]) => normalizeDistrict(configuredDistrict) === district)?.[1];
      if (allowed && !allowed.some((item) => item.trim().toLocaleLowerCase("en-BD") === canonicalUpazila)) {
        throw new RangeError("The selected upazila does not belong to the selected district.");
      }
    }
  } else {
    const legacy = config.legacyDistrictCharges ?? {};
    const legacyMatch = Object.entries(legacy).find(([district]) => normalizeDistrict(district) === normalizeDistrict(address.district));
    charge = legacyMatch?.[1] ?? config.defaultCharge;
  }
  const threshold = config.freeShippingThreshold ?? config.siteFreeShippingThreshold;
  const freeShipping = threshold != null && decimal(discountedSubtotal).greaterThanOrEqualTo(threshold);
  return { charge: money(freeShipping ? 0 : charge), matchedTemplateId: selected?.id ?? null, freeShipping };
}
