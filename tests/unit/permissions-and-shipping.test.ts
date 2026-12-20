import { describe, expect, it } from "vitest";
import { assertAuthorized } from "@/modules/identity-access/domain/policies/authorization.policy";
import { validateRolePermissionAssignment } from "@/modules/identity-access/domain/policies/permission-catalog.policy";
import { calculateShipping } from "@/modules/ecommerce/domain/policies/shipping.policy";

describe("authorization and site shipping policies", () => {
  it("requires permission and store access independently", () => {
    const actor = {
      isAdministrator: false,
      permissions: new Set(["orders.create"] as const),
      accessibleStoreIds: new Set(["s1"]),
      activeStoreIds: new Set(["s1", "s2"]),
    };
    expect(() => assertAuthorized(actor, ["orders.create"], ["s1"])).not.toThrow();
    expect(() => assertAuthorized(actor, ["orders.create"], ["s2"])).toThrow(/store/i);
    expect(() => assertAuthorized(actor, ["orders.cancel"], ["s1"])).toThrow(/permission/i);
  });
  it("prevents operational and access-control admin-only permissions on regular roles", () => {
    for (const permission of ["inventory.override", "users.manage", "roles.manage"] as const) {
      expect(() => validateRolePermissionAssignment(false, [permission])).toThrow(
        /administrator-only/i,
      );
      expect(() => validateRolePermissionAssignment(true, [permission])).not.toThrow();
    }
  });
  it("uses priority templates and does not fall back to legacy rates when templates exist", () => {
    const result = calculateShipping(
      {
        defaultCharge: "120",
        legacyDistrictCharges: { Dhaka: "75" },
        templates: [
          { id: "low", priority: 1, districts: ["Dhaka"], charge: "100" },
          { id: "high", priority: 5, districts: ["Dhaka"], charge: "60" },
        ],
      },
      { district: "Dhaka" },
      "800",
    );
    expect(result.charge).toBe("60.00");
    expect(result.matchedTemplateId).toBe("high");
  });
  it("uses discounted subtotal for free shipping and rejects invalid upazila", () => {
    const config = {
      defaultCharge: "100",
      freeShippingThreshold: "500",
      templates: [
        {
          id: "dhaka",
          priority: 1,
          districts: ["Dhaka"],
          charge: "90",
          upazilas: { Dhaka: ["Uttara"] },
        },
      ],
    };
    expect(calculateShipping(config, { district: "Dhaka", upazila: "Uttara" }, "500").charge).toBe(
      "0.00",
    );
    expect(() =>
      calculateShipping(config, { district: "Dhaka", upazila: "Bogura Sadar" }, "400"),
    ).toThrow(/upazila/i);
  });
});
