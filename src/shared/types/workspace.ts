export type WorkspaceOrderStatus = "Pending" | "Confirmed" | "Pre-order" | "On hold" | "Ready to dispatch" | "Packaged" | "Dispatched" | "Delivered" | "Return processing" | "Exchange processing" | "Returned" | "Exchanged" | "Damaged" | "Lost" | "Partially delivered" | "Partially exchanged" | "PD processing" | "PX processing" | "Cancelled" | "Mixed";
export type WorkspaceChannel = "Facebook" | "Instagram" | "In-store" | "Website" | "Other";

export interface WorkspaceStore {
  id: string;
  code: string;
  name: string;
  type: "STORE" | "WAREHOUSE";
}

export interface WorkspaceOrderLine {
  id: string;
  stockItemId: string;
  product: string;
  sku: string;
  variant: string;
  quantity: number;
  status: WorkspaceOrderStatus;
  unitPrice: string;
  lineDiscount: string;
  lineTotal: string;
}

export interface WorkspaceOrder {
  /** Display code; stable database ID is available as recordId. */
  id: string;
  recordId: string;
  storeId: string;
  customerId: string | null;
  customer: string;
  phone: string;
  address: string;
  channel: WorkspaceChannel;
  status: WorkspaceOrderStatus;
  product: string;
  sku: string;
  variant: string;
  quantity: number;
  lines: WorkspaceOrderLine[];
  unitPrice: string;
  lineDiscount: string;
  orderDiscount: string;
  deliveryCharge: string;
  collectable: string;
  collected: string | null;
  courier: string | null;
  consignment: string | null;
  courierBooked: boolean;
  settlementStatus: "Not applicable" | "Unsettled" | "In payment" | "Settled" | null;
  date: string;
  createdAt: string;
  holdUntil?: string | null;
  labels: { text: string; type: "DANGER" | "ATTENTION" | "POSITIVE" | "GENERAL"; source: "SYSTEM" | "MANUAL" }[];
}

export interface WorkspaceProduct {
  /** Sellable stock-item ID, used by the existing order and inventory workflows. */
  id: string;
  productRecordId: string;
  title: string;
  sku: string;
  variant: string;
  category: string;
  price: string;
  cost: string | null;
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
  recordId: string;
  supplier: string;
  store: string;
  storeId: string;
  status: "Pending" | "Partially received" | "Complete" | "Cancelled";
  ordered: number;
  received: number;
  pending: number;
  total: string | null;
  date: string;
  lines: { stockItemId: string; product: string; sku: string; quantityPending: number }[];
}

export interface WorkspaceCustomer {
  id: string;
  name: string;
  phone: string;
  alternatePhone: string;
  address: string;
  active: boolean;
}

export interface WorkspaceExpense {
  id: string;
  type: string;
  store: string;
  storeId: string | null;
  amount: string;
  date: string;
  note: string;
}

export interface WorkspaceRack {
  id: string;
  number: string;
  label: string;
  stock: { stockItemId: string; sku: string; product: string; quantity: number; version: number }[];
}

export interface WorkspaceAdjustment {
  id: string;
  code: string;
  note: string;
  reason: string;
  createdById: string;
  lines: { stockItemId: string; sku: string; quantity: number }[];
}

export interface ReadyParcelWorkspace {
  id: string | null;
  active: boolean;
  paused: boolean;
  orders: { orderId: string; decision: "Unprocessed" | "Packaged" | "Skipped"; racks: { rackId: string; rackNumber: string; stockItemId: string; quantity: number; expectedVersion: number }[]; frozen: boolean }[];
  currentIndex: number;
}

export interface WorkspaceData {
  activeStoreId: string | null;
  stores: WorkspaceStore[];
  canViewCosts: boolean;
  canViewPayments: boolean;
  canViewInStorePayments: boolean;
  customers: WorkspaceCustomer[];
  orders: WorkspaceOrder[];
  products: WorkspaceProduct[];
  stock: WorkspaceStock[];
  purchases: WorkspacePurchase[];
  expenses: WorkspaceExpense[];
  racks: WorkspaceRack[];
  adjustments: WorkspaceAdjustment[];
  readyParcel: ReadyParcelWorkspace;
}

export function emptyWorkspaceData(): WorkspaceData {
  return {
    activeStoreId: null,
    stores: [],
    canViewCosts: false,
    canViewPayments: false,
    canViewInStorePayments: false,
    customers: [],
    orders: [],
    products: [],
    stock: [],
    purchases: [],
    expenses: [],
    racks: [],
    adjustments: [],
    readyParcel: { id: null, active: false, paused: false, orders: [], currentIndex: 0 },
  };
}
