export type WorkspaceOrderStatus = "Pending" | "Confirmed" | "Pre-order" | "On hold" | "Ready to dispatch" | "Packaged" | "Dispatched" | "Delivered" | "Return processing" | "Exchange processing" | "Returned" | "Exchanged" | "Damaged" | "Lost" | "Partially delivered" | "Partially exchanged" | "PD processing" | "PX processing" | "Cancelled" | "Mixed";
export type WorkspaceChannel = "Facebook" | "Instagram" | "In-store" | "Website" | "Other";

export interface WorkspaceOrder {
  id: string;
  customer: string;
  phone: string;
  address: string;
  channel: WorkspaceChannel;
  status: WorkspaceOrderStatus;
  product: string;
  sku: string;
  variant: string;
  quantity: number;
  unitPrice: string;
  lineDiscount: string;
  orderDiscount: string;
  deliveryCharge: string;
  collectable: string;
  collected: string;
  courier: string | null;
  consignment: string | null;
  courierBooked: boolean;
  date: string;
  holdUntil?: string | null;
  labels: { text: string; type: "DANGER" | "ATTENTION" | "POSITIVE" | "GENERAL"; source: "SYSTEM" | "MANUAL" }[];
}

export interface WorkspaceProduct {
  id: string;
  title: string;
  sku: string;
  variant: string;
  category: string;
  price: string;
  cost: string;
  available: number;
  imageTone: string;
  archived?: boolean;
}

export interface WorkspaceStock {
  productId: string;
  available: number;
  booked: number;
  inAir: number;
  lostInAir?: number;
  incoming: number;
  outgoing: number;
  damaged: number;
  complete: number;
  lost: number;
}

export interface WorkspacePurchase {
  id: string;
  supplier: string;
  store: string;
  status: "Pending" | "Partially received" | "Complete" | "Cancelled";
  ordered: number;
  received: number;
  pending: number;
  total: string;
  date: string;
}

export interface ReadyParcelWorkspace {
  active: boolean;
  paused: boolean;
  orders: { orderId: string; decision: "Unprocessed" | "Packaged" | "Skipped"; racks: { rackId: string; rackNumber: string; stockItemId: string; quantity: number; expectedVersion: number }[]; frozen: boolean }[];
  currentIndex: number;
}

export interface WorkspaceCustomer {
  id: string;
  name: string;
  phone: string;
  alternatePhone: string;
  address: string;
  active: boolean;
}

export interface WorkspaceData {
  customers: WorkspaceCustomer[];
  orders: WorkspaceOrder[];
  products: WorkspaceProduct[];
  stock: WorkspaceStock[];
  purchases: WorkspacePurchase[];
  readyParcel: ReadyParcelWorkspace;
}
