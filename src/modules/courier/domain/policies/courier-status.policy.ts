export type NormalizedCourierStatus = "NOT_BOOKED" | "BOOKED" | "IN_TRANSIT" | "DELIVERED" | "PARTIALLY_DELIVERED" | "RETURNED" | "CANCELLED" | "UNKNOWN";

const statusMap: Record<string, NormalizedCourierStatus> = {
  booked: "BOOKED", pending: "BOOKED", in_transit: "IN_TRANSIT", "in-transit": "IN_TRANSIT", picked: "IN_TRANSIT", delivered: "DELIVERED", partial_delivered: "PARTIALLY_DELIVERED", partially_delivered: "PARTIALLY_DELIVERED", returned: "RETURNED", cancelled: "CANCELLED", canceled: "CANCELLED",
};
export function normalizeCourierStatus(providerStatus: string): NormalizedCourierStatus {
  return statusMap[providerStatus.trim().toLocaleLowerCase("en").replace(/\s+/g, "_")] ?? "UNKNOWN";
}
