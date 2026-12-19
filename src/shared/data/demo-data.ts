import type { WorkspaceData } from "@/shared/types/workspace";
import type { RackCandidate } from "@/modules/inventory/domain/policies/rack-picking.policy";

export const demoRackStock: RackCandidate[] = [
  { rackId: "rack-ar-1", rackNumber: "A-02", stockItemId: "AR-FX-039", quantity: 6, version: 2, hasPendingWork: false },
  { rackId: "rack-ar-2", rackNumber: "B-04", stockItemId: "AR-FX-039", quantity: 2, version: 3, hasPendingWork: false },
  { rackId: "rack-lm-1", rackNumber: "C-01", stockItemId: "LM-CR-001", quantity: 4, version: 1, hasPendingWork: false },
  { rackId: "rack-lm-2", rackNumber: "C-03", stockItemId: "LM-CR-001", quantity: 1, version: 0, hasPendingWork: false },
  { rackId: "rack-nr-1", rackNumber: "D-01", stockItemId: "NR-TT-002", quantity: 4, version: 2, hasPendingWork: false },
  { rackId: "rack-mc-1", rackNumber: "E-02", stockItemId: "MC-BP-004", quantity: 3, version: 1, hasPendingWork: false },
  { rackId: "rack-ar-3", rackNumber: "B-06", stockItemId: "AR-FX-041", quantity: 2, version: 1, hasPendingWork: false },
];

export const demoWorkspace: WorkspaceData = {
  customers: [
    { id: "CUS-001", name: "Tasnim Akter", phone: "01712-345678", alternatePhone: "", address: "College Road, Bogura Sadar", active: true },
    { id: "CUS-002", name: "Sakib Rahman", phone: "01819-840267", alternatePhone: "", address: "Shibbari, Khulna Sadar", active: true },
    { id: "CUS-003", name: "Mehjabin Chowdhury", phone: "01922-675410", alternatePhone: "", address: "Kazla, Rajshahi", active: true },
    { id: "CUS-004", name: "Nafis Ahmed", phone: "01610-188420", alternatePhone: "", address: "Jhautala, Cumilla", active: true },
    { id: "CUS-005", name: "Rafia Sultana", phone: "01734-990312", alternatePhone: "", address: "Uttara, Dhaka", active: true },
    { id: "CUS-006", name: "Anika Islam", phone: "01844-271006", alternatePhone: "", address: "Zindabazar, Sylhet", active: true },
    { id: "CUS-007", name: "Arif Hossain", phone: "01307-551209", alternatePhone: "", address: "Natore Sadar, Natore", active: true },
  ],
  orders: [
    { id: "BMS-24018", customer: "Tasnim Akter", phone: "01712-345678", address: "College Road, Bogura Sadar", channel: "Facebook", status: "Dispatched", product: "AeroRun Flex Runner", sku: "AR-FX-039", variant: "Black · 39", quantity: 1, unitPrice: "3250.00", lineDiscount: "150.00", orderDiscount: "0.00", deliveryCharge: "80.00", collectable: "3180.00", collected: "3180.00", courier: "Steadfast", consignment: "SFD-942831", courierBooked: true, date: "Today, 10:34 AM", labels: [{ text: "COD confirmed", type: "POSITIVE", source: "SYSTEM" }] },
    { id: "BMS-24017", customer: "Sakib Rahman", phone: "01819-840267", address: "Shibbari, Khulna Sadar", channel: "Facebook", status: "Delivered", product: "Luna Mini Crossbody", sku: "LM-CR-001", variant: "Sand", quantity: 1, unitPrice: "2450.00", lineDiscount: "0.00", orderDiscount: "100.00", deliveryCharge: "100.00", collectable: "2450.00", collected: "2450.00", courier: "Steadfast", consignment: "SFD-942774", courierBooked: true, date: "Today, 9:52 AM", labels: [] },
    { id: "BMS-24016", customer: "Mehjabin Chowdhury", phone: "01922-675410", address: "Kazla, Rajshahi", channel: "Instagram", status: "Ready to dispatch", product: "Nora Everyday Tote", sku: "NR-TT-002", variant: "Olive", quantity: 1, unitPrice: "1890.00", lineDiscount: "0.00", orderDiscount: "0.00", deliveryCharge: "80.00", collectable: "1970.00", collected: "500.00", courier: "Steadfast", consignment: "SFD-942701", courierBooked: true, date: "Today, 9:21 AM", labels: [{ text: "Gift wrap", type: "GENERAL", source: "MANUAL" }] },
    { id: "BMS-24015", customer: "Nafis Ahmed", phone: "01610-188420", address: "Jhautala, Cumilla", channel: "Website", status: "Confirmed", product: "AeroRun Flex Runner", sku: "AR-FX-041", variant: "White · 41", quantity: 2, unitPrice: "3250.00", lineDiscount: "0.00", orderDiscount: "200.00", deliveryCharge: "120.00", collectable: "6420.00", collected: "1000.00", courier: null, consignment: null, courierBooked: false, date: "Today, 8:46 AM", labels: [] },
    { id: "BMS-24014", customer: "Rafia Sultana", phone: "01734-990312", address: "Uttara, Dhaka", channel: "Facebook", status: "Pending", product: "Mira City Backpack", sku: "MC-BP-004", variant: "Charcoal", quantity: 1, unitPrice: "3590.00", lineDiscount: "0.00", orderDiscount: "0.00", deliveryCharge: "120.00", collectable: "3710.00", collected: "0.00", courier: null, consignment: null, courierBooked: false, date: "Yesterday, 6:18 PM", labels: [{ text: "New customer", type: "ATTENTION", source: "SYSTEM" }] },
    { id: "BMS-24013", customer: "Anika Islam", phone: "01844-271006", address: "Zindabazar, Sylhet", channel: "Facebook", status: "Return processing", product: "Luna Mini Crossbody", sku: "LM-CR-003", variant: "Cocoa", quantity: 1, unitPrice: "2450.00", lineDiscount: "0.00", orderDiscount: "0.00", deliveryCharge: "100.00", collectable: "2550.00", collected: "2550.00", courier: "Steadfast", consignment: "SFD-941962", courierBooked: true, date: "Yesterday, 4:03 PM", labels: [{ text: "Courier return", type: "DANGER", source: "SYSTEM" }] },
    { id: "BMS-24012", customer: "Arif Hossain", phone: "01307-551209", address: "Natore Sadar, Natore", channel: "In-store", status: "Delivered", product: "Nora Everyday Tote", sku: "NR-TT-001", variant: "Black", quantity: 1, unitPrice: "1890.00", lineDiscount: "90.00", orderDiscount: "0.00", deliveryCharge: "0.00", collectable: "1800.00", collected: "1800.00", courier: null, consignment: null, courierBooked: false, date: "Yesterday, 2:31 PM", labels: [] },
  ],
  products: [
    { id: "prod-1", title: "AeroRun Flex Runner", sku: "AR-FX-039", variant: "Black · 39", category: "Sneakers", price: "3250.00", cost: "1840.00", available: 18, imageTone: "mint" },
    { id: "prod-2", title: "Luna Mini Crossbody", sku: "LM-CR-001", variant: "Sand", category: "Crossbody bags", price: "2450.00", cost: "1280.00", available: 12, imageTone: "sand" },
    { id: "prod-3", title: "Nora Everyday Tote", sku: "NR-TT-002", variant: "Olive", category: "Tote bags", price: "1890.00", cost: "930.00", available: 24, imageTone: "lilac" },
    { id: "prod-4", title: "Mira City Backpack", sku: "MC-BP-004", variant: "Charcoal", category: "Backpacks", price: "3590.00", cost: "2050.00", available: 7, imageTone: "blue" },
    { id: "prod-5", title: "AeroRun Flex Runner", sku: "AR-FX-041", variant: "White · 41", category: "Sneakers", price: "3250.00", cost: "1840.00", available: 3, imageTone: "cream" },
    { id: "prod-6", title: "Mira City Backpack", sku: "MC-BP-002", variant: "Moss", category: "Backpacks", price: "3590.00", cost: "2050.00", available: 0, imageTone: "blue" },
  ],
  stock: [
    { productId: "prod-1", available: 18, booked: 4, inAir: 12, incoming: 0, outgoing: 3, damaged: 1, complete: 146, lost: 0 },
    { productId: "prod-2", available: 12, booked: 2, inAir: 0, incoming: 1, outgoing: 2, damaged: 0, complete: 88, lost: 1 },
    { productId: "prod-3", available: 24, booked: 3, inAir: 8, incoming: 0, outgoing: 1, damaged: 0, complete: 213, lost: 0 },
    { productId: "prod-4", available: 7, booked: 5, inAir: 0, incoming: 0, outgoing: 4, damaged: 1, complete: 61, lost: 0 },
    { productId: "prod-5", available: 3, booked: 2, inAir: 6, incoming: 0, outgoing: 1, damaged: 0, complete: 34, lost: 0 },
    { productId: "prod-6", available: 0, booked: 1, inAir: 0, incoming: 1, outgoing: 0, damaged: 0, complete: 49, lost: 0 },
  ],
  purchases: [
    { id: "PO-0086", supplier: "Stride Footwear Ltd.", store: "Bogura Main Store", status: "Partially received", ordered: 48, received: 32, pending: 16, total: "84,620.00", date: "12 Dec 2026" },
    { id: "PO-0085", supplier: "Urban Carry Co.", store: "Bogura Main Store", status: "Pending", ordered: 30, received: 0, pending: 30, total: "52,400.00", date: "11 Dec 2026" },
    { id: "PO-0084", supplier: "Stride Footwear Ltd.", store: "Rajshahi Warehouse", status: "Complete", ordered: 36, received: 36, pending: 0, total: "63,180.00", date: "08 Dec 2026" },
    { id: "PO-0083", supplier: "Canvas & Co.", store: "Bogura Main Store", status: "Complete", ordered: 24, received: 24, pending: 0, total: "22,320.00", date: "05 Dec 2026" },
  ],
  readyParcel: { active: false, paused: false, orders: [], currentIndex: 0 },
};

export const salesSeries = [
  { day: "Mon", thisWeek: 31200, lastWeek: 25400 },
  { day: "Tue", thisWeek: 42800, lastWeek: 36200 },
  { day: "Wed", thisWeek: 36500, lastWeek: 41900 },
  { day: "Thu", thisWeek: 58200, lastWeek: 39800 },
  { day: "Fri", thisWeek: 47200, lastWeek: 44300 },
  { day: "Sat", thisWeek: 71400, lastWeek: 51200 },
  { day: "Sun", thisWeek: 59400, lastWeek: 46500 },
];
