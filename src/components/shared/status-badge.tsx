import type { WorkspaceOrderStatus, WorkspacePurchase } from "@/shared/types/workspace";

const statusClass: Record<WorkspaceOrderStatus | WorkspacePurchase["status"], string> = {
  Pending: "status-pending",
  Confirmed: "status-confirmed",
  "Pre-order": "status-preorder",
  "On hold": "status-hold",
  "Ready to dispatch": "status-ready",
  Packaged: "status-packaged",
  Dispatched: "status-dispatched",
  Delivered: "status-delivered",
  "Return processing": "status-return",
  "Exchange processing": "status-return",
  Returned: "status-neutral",
  Exchanged: "status-delivered",
  Damaged: "status-danger",
  Lost: "status-danger",
  "Partially delivered": "status-ready",
  "Partially exchanged": "status-ready",
  "PD processing": "status-return",
  "PX processing": "status-return",
  Cancelled: "status-neutral",
  Mixed: "status-danger",
  "Partially received": "status-ready",
  Complete: "status-delivered",
};

export function StatusBadge({ status, dot = true }: { status: WorkspaceOrderStatus | WorkspacePurchase["status"]; dot?: boolean }) {
  return <span className={`status-badge ${statusClass[status] ?? "status-neutral"}`}>{dot && <i aria-hidden="true" />}{status}</span>;
}
