-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "StoreType" AS ENUM ('STORE', 'WAREHOUSE');

-- CreateEnum
CREATE TYPE "InventoryBucket" AS ENUM ('IN_AIR', 'LOST_IN_AIR', 'AVAILABLE', 'BOOKED', 'INCOMING_TRANSIT', 'OUTGOING_TRANSIT', 'DAMAGED', 'COMPLETE', 'LOST');

-- CreateEnum
CREATE TYPE "MovementOrigin" AS ENUM ('ORDER', 'PURCHASE', 'ADJUSTMENT', 'TRANSFER');

-- CreateEnum
CREATE TYPE "MovementType" AS ENUM ('PURCHASE_ORDER', 'PURCHASE_RECEIPT', 'PURCHASE_EXTRA_RECEIPT', 'PURCHASE_LOST', 'PURCHASE_CANCEL', 'ORDER_RESERVE', 'ORDER_RELEASE', 'ORDER_DISPATCH', 'ORDER_DELIVER', 'ORDER_RETURN_START', 'RETURN_RECEIPT', 'COUNTER_SALE', 'ADJUSTMENT', 'TRANSFER', 'REVERSAL', 'DAMAGE_RECOVERY', 'COURIER_RETURN_START', 'DAMAGE');

-- CreateEnum
CREATE TYPE "AdjustmentStatus" AS ENUM ('DRAFT', 'POSTED', 'REVERSED');

-- CreateEnum
CREATE TYPE "AdjustmentReason" AS ENUM ('STOCK_COUNT', 'LOST', 'FOUND', 'SAMPLE_GIFT', 'WRITE_OFF', 'DAMAGE_RECOVERY', 'OTHER');

-- CreateEnum
CREATE TYPE "PurchaseStatus" AS ENUM ('PENDING', 'PARTIALLY_RECEIVED', 'COMPLETE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "OrderChannel" AS ENUM ('FACEBOOK', 'INSTAGRAM', 'IN_STORE', 'OTHER', 'WEBSITE');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PENDING', 'CONFIRMED', 'PRE_ORDER', 'ON_HOLD', 'READY_TO_DISPATCH', 'PACKAGED', 'DISPATCHED', 'DELIVERED', 'RETURN_PROCESSING', 'EXCHANGE_PROCESSING', 'RETURNED', 'EXCHANGED', 'DAMAGED', 'LOST', 'CANCELLED', 'PD_PROCESSING', 'PX_PROCESSING', 'PARTIALLY_DELIVERED', 'PARTIALLY_EXCHANGED', 'MIXED');

-- CreateEnum
CREATE TYPE "OrderLineStatus" AS ENUM ('PENDING', 'CONFIRMED', 'PRE_ORDER', 'ON_HOLD', 'READY_TO_DISPATCH', 'PACKAGED', 'DISPATCHED', 'DELIVERED', 'RETURN_PROCESSING', 'EXCHANGE_PROCESSING', 'RETURNED', 'EXCHANGED', 'DAMAGED', 'LOST', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CourierStatus" AS ENUM ('NOT_BOOKED', 'BOOKED', 'IN_TRANSIT', 'DELIVERED', 'PARTIALLY_DELIVERED', 'RETURNED', 'CANCELLED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "SettlementStatus" AS ENUM ('NOT_APPLICABLE', 'UNSETTLED', 'IN_PAYMENT', 'SETTLED');

-- CreateEnum
CREATE TYPE "LabelType" AS ENUM ('DANGER', 'ATTENTION', 'POSITIVE', 'GENERAL');

-- CreateEnum
CREATE TYPE "LabelSource" AS ENUM ('SYSTEM', 'MANUAL');

-- CreateEnum
CREATE TYPE "ReturnReason" AS ENUM ('CUSTOMER_REJECTED', 'WRONG_SIZE', 'DEFECTIVE', 'WRONG_ITEM', 'COURIER_RETURN', 'OTHER');

-- CreateEnum
CREATE TYPE "ReturnDisposition" AS ENUM ('SELLABLE', 'DAMAGED', 'LOST');

-- CreateEnum
CREATE TYPE "RefundMethod" AS ENUM ('CASH', 'BKASH', 'NAGAD', 'BANK_TRANSFER', 'OTHER');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'BKASH', 'NAGAD', 'BANK_TRANSFER', 'CARD', 'OTHER');

-- CreateEnum
CREATE TYPE "DiscountKind" AS ENUM ('FIXED', 'PERCENT');

-- CreateEnum
CREATE TYPE "ExpenseType" AS ENUM ('ADVERTISEMENT', 'SALARY', 'PACKAGING_MATERIALS', 'RENT', 'OTHER');

-- CreateEnum
CREATE TYPE "AccountingBatchStatus" AS ENUM ('DRAFT', 'FINALIZED', 'REVERSED');

-- CreateEnum
CREATE TYPE "ReadyParcelStatus" AS ENUM ('ACTIVE', 'PAUSED', 'COMPLETED', 'DISCARDED');

-- CreateEnum
CREATE TYPE "ReadyParcelDecision" AS ENUM ('UNPROCESSED', 'PACKAGED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "ProviderKind" AS ENUM ('STEADFAST', 'DEMO', 'MANUAL');

-- CreateEnum
CREATE TYPE "EcommerceCatalogueMode" AS ENUM ('ALL_ACTIVE', 'SELECTED');

-- CreateEnum
CREATE TYPE "EcommercePaymentMethod" AS ENUM ('COD', 'BKASH_TOKENIZED');

-- CreateEnum
CREATE TYPE "PaymentAttemptStatus" AS ENUM ('PENDING', 'INITIATED', 'SUCCEEDED', 'FAILED', 'AMBIGUOUS', 'CANCELLED');

-- CreateEnum
CREATE TYPE "BackgroundJobStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "passwordHash" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "roleId" TEXT,
    "primaryStoreId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" TEXT NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accounts" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMPTZ(3),
    "refreshTokenExpiresAt" TIMESTAMPTZ(3),
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verifications" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Role" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isAdmin" BOOLEAN NOT NULL DEFAULT false,
    "protected" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Permission" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "adminOnly" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RolePermission" (
    "roleId" TEXT NOT NULL,
    "permissionId" TEXT NOT NULL,

    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("roleId","permissionId")
);

-- CreateTable
CREATE TABLE "UserStore" (
    "userId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,

    CONSTRAINT "UserStore_pkey" PRIMARY KEY ("userId","storeId")
);

-- CreateTable
CREATE TABLE "Employee" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "title" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "hiredAt" DATE,
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Store" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "StoreType" NOT NULL DEFAULT 'STORE',
    "address" TEXT,
    "district" TEXT,
    "phone" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Store_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppSetting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "AppSetting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "DocumentSequence" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "nextValue" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "DocumentSequence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BarcodeSequence" (
    "id" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "nextValue" BIGINT NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "BarcodeSequence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Supplier" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Category" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "parentId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Brand" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Brand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attribute" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Attribute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttributeValue" (
    "id" TEXT NOT NULL,
    "attributeId" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    CONSTRAINT "AttributeValue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "productType" TEXT NOT NULL DEFAULT 'REGULAR',
    "categoryId" TEXT,
    "brandId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "archivedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductImage" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "alt" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ProductImage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductAttribute" (
    "productId" TEXT NOT NULL,
    "attributeId" TEXT NOT NULL,
    "value" TEXT,

    CONSTRAINT "ProductAttribute_pkey" PRIMARY KEY ("productId","attributeId")
);

-- CreateTable
CREATE TABLE "ProductAttributeValue" (
    "productId" TEXT NOT NULL,
    "attributeValueId" TEXT NOT NULL,

    CONSTRAINT "ProductAttributeValue_pkey" PRIMARY KEY ("productId","attributeValueId")
);

-- CreateTable
CREATE TABLE "ProductVariant" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "barcode" TEXT,
    "price" DECIMAL(14,2) NOT NULL,
    "currentCost" DECIMAL(14,2),
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ProductVariant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductVariantAttribute" (
    "variantId" TEXT NOT NULL,
    "attributeId" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    CONSTRAINT "ProductVariantAttribute_pkey" PRIMARY KEY ("variantId","attributeId")
);

-- CreateTable
CREATE TABLE "StockItem" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "variantId" TEXT,
    "sku" TEXT NOT NULL,
    "barcode" TEXT,
    "variantLabel" TEXT,
    "price" DECIMAL(14,2) NOT NULL,
    "currentCost" DECIMAL(14,2),
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "StockItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryBalance" (
    "id" TEXT NOT NULL,
    "stockItemId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "bucket" "InventoryBucket" NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "InventoryBalance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryMovement" (
    "id" TEXT NOT NULL,
    "operationId" TEXT NOT NULL,
    "stockItemId" TEXT NOT NULL,
    "sourceBucket" "InventoryBucket",
    "destinationBucket" "InventoryBucket",
    "sourceStoreId" TEXT,
    "destinationStoreId" TEXT,
    "quantity" INTEGER NOT NULL,
    "type" "MovementType" NOT NULL,
    "origin" "MovementOrigin" NOT NULL,
    "referenceId" TEXT NOT NULL,
    "orderLineId" TEXT,
    "purchaseLineId" TEXT,
    "purchaseReceiptLineId" TEXT,
    "adjustmentLineId" TEXT,
    "transferLineId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "reversalOfId" TEXT,
    "reason" TEXT,
    "actorId" TEXT,
    "actorName" TEXT,
    "sourceBalanceAfter" INTEGER,
    "destinationBalanceAfter" INTEGER,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryMovement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryAdjustment" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "status" "AdjustmentStatus" NOT NULL DEFAULT 'DRAFT',
    "reason" "AdjustmentReason" NOT NULL,
    "note" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "approvedById" TEXT,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "postedAt" TIMESTAMPTZ(3),
    "reversedAt" TIMESTAMPTZ(3),

    CONSTRAINT "InventoryAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryAdjustmentLine" (
    "id" TEXT NOT NULL,
    "adjustmentId" TEXT NOT NULL,
    "stockItemId" TEXT NOT NULL,
    "sourceBucket" "InventoryBucket",
    "destinationBucket" "InventoryBucket",
    "quantity" INTEGER NOT NULL,
    "note" TEXT,

    CONSTRAINT "InventoryAdjustmentLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Transfer" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "sourceStoreId" TEXT NOT NULL,
    "destinationStoreId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'POSTED',
    "reason" TEXT,
    "createdById" TEXT NOT NULL,
    "reversedById" TEXT,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reversedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Transfer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransferLine" (
    "id" TEXT NOT NULL,
    "transferId" TEXT NOT NULL,
    "stockItemId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "TransferLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryRack" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "label" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "InventoryRack_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RackStock" (
    "id" TEXT NOT NULL,
    "rackId" TEXT NOT NULL,
    "stockItemId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "RackStock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RackPending" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "stockItemId" TEXT NOT NULL,
    "movementId" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "completedQty" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RackPending_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Purchase" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "supplierId" TEXT,
    "supplierName" TEXT NOT NULL,
    "supplierPhone" TEXT,
    "supplierAddress" TEXT,
    "status" "PurchaseStatus" NOT NULL DEFAULT 'PENDING',
    "extraCharge" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "note" TEXT,
    "orderedAt" TIMESTAMPTZ(3),
    "createdById" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMPTZ(3),
    "cancelledAt" TIMESTAMPTZ(3),
    "cancelReason" TEXT,

    CONSTRAINT "Purchase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseLine" (
    "id" TEXT NOT NULL,
    "purchaseId" TEXT NOT NULL,
    "stockItemId" TEXT NOT NULL,
    "titleSnapshot" TEXT NOT NULL,
    "skuSnapshot" TEXT NOT NULL,
    "variantSnapshot" TEXT,
    "orderedQty" INTEGER NOT NULL,
    "receivedQty" INTEGER NOT NULL DEFAULT 0,
    "lostQty" INTEGER NOT NULL DEFAULT 0,
    "unitCost" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "PurchaseLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseReceipt" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "purchaseId" TEXT NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT NOT NULL,
    "idempotencyKey" TEXT,
    "note" TEXT,

    CONSTRAINT "PurchaseReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseReceiptLine" (
    "id" TEXT NOT NULL,
    "receiptId" TEXT NOT NULL,
    "purchaseLineId" TEXT NOT NULL,
    "receivedQty" INTEGER NOT NULL DEFAULT 0,
    "extraQty" INTEGER NOT NULL DEFAULT 0,
    "unitCost" DECIMAL(14,2) NOT NULL,
    "isExtra" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT,

    CONSTRAINT "PurchaseReceiptLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Customer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "alternatePhone" TEXT,
    "email" TEXT,
    "notes" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "archivedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerAddress" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "label" TEXT,
    "address" TEXT NOT NULL,
    "district" TEXT NOT NULL,
    "upazila" TEXT,
    "phone" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "CustomerAddress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "idempotencyKey" TEXT,
    "createRequestHash" TEXT,
    "customerId" TEXT,
    "channel" "OrderChannel" NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'PENDING',
    "courierStatus" "CourierStatus" NOT NULL DEFAULT 'NOT_BOOKED',
    "settlementStatus" "SettlementStatus" NOT NULL DEFAULT 'UNSETTLED',
    "customerName" TEXT NOT NULL,
    "customerPhone" TEXT,
    "alternatePhone" TEXT,
    "deliveryAddress" TEXT,
    "district" TEXT,
    "upazila" TEXT,
    "note" TEXT,
    "courierNote" TEXT,
    "orderDate" DATE,
    "holdUntil" DATE,
    "subtotal" DECIMAL(14,2) NOT NULL,
    "lineDiscountTotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "orderDiscount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "orderDiscountKind" "DiscountKind" NOT NULL DEFAULT 'FIXED',
    "orderDiscountInput" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "deliveryCharge" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "customerCollectable" DECIMAL(14,2) NOT NULL,
    "advanceAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "inStoreCollected" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "courierCollected" DECIMAL(14,2),
    "codCharge" DECIMAL(14,2),
    "courierDeliveryCharge" DECIMAL(14,2),
    "courierFinancialComplete" BOOLEAN NOT NULL DEFAULT false,
    "siteId" TEXT,
    "exchangeOfOrderId" TEXT,
    "createdById" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderLine" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "stockItemId" TEXT NOT NULL,
    "parentLineId" TEXT,
    "titleSnapshot" TEXT NOT NULL,
    "skuSnapshot" TEXT NOT NULL,
    "variantSnapshot" TEXT,
    "quantity" INTEGER NOT NULL,
    "status" "OrderLineStatus" NOT NULL,
    "unitPrice" DECIMAL(14,2) NOT NULL,
    "lineDiscount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "lineTotal" DECIMAL(14,2) NOT NULL,
    "historicalUnitCost" DECIMAL(14,2),
    "version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "OrderLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderStatusHistory" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "fromStatus" "OrderStatus",
    "toStatus" "OrderStatus" NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderStatusHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderDeliveryLog" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "quantity" INTEGER,
    "note" TEXT,
    "actorId" TEXT,
    "actorName" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderDeliveryLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderLabel" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "type" "LabelType" NOT NULL,
    "source" "LabelSource" NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderLabel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReturnEntry" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "orderLineId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "reason" "ReturnReason" NOT NULL,
    "expectedStoreId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'IN_TRANSIT',
    "disposition" "ReturnDisposition",
    "note" TEXT,
    "startedById" TEXT NOT NULL,
    "receivedById" TEXT,
    "startedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "receivedAt" TIMESTAMPTZ(3),

    CONSTRAINT "ReturnEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExchangeLink" (
    "id" TEXT NOT NULL,
    "originalOrderLineId" TEXT NOT NULL,
    "replacementOrderId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "linkedOriginalUnitCost" DECIMAL(14,2),
    "status" TEXT NOT NULL DEFAULT 'PROCESSING',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMPTZ(3),

    CONSTRAINT "ExchangeLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Refund" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "method" "RefundMethod" NOT NULL,
    "reason" TEXT NOT NULL,
    "reference" TEXT,
    "actorId" TEXT NOT NULL,
    "overrideReason" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Refund_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourierAccount" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "provider" "ProviderKind" NOT NULL,
    "encryptedCredentials" TEXT,
    "credentialKeyVersion" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "capabilities" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CourierAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourierConsignment" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "courierAccountId" TEXT NOT NULL,
    "providerConsignmentId" TEXT,
    "stableReference" TEXT NOT NULL,
    "status" "CourierStatus" NOT NULL DEFAULT 'NOT_BOOKED',
    "bookingRequestHash" TEXT,
    "metadata" JSONB,
    "bookedAt" TIMESTAMPTZ(3),
    "syncedAt" TIMESTAMPTZ(3),

    CONSTRAINT "CourierConsignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourierEvent" (
    "id" TEXT NOT NULL,
    "consignmentId" TEXT NOT NULL,
    "providerEventId" TEXT,
    "reportedStatus" TEXT NOT NULL,
    "normalizedStatus" "CourierStatus" NOT NULL,
    "payloadRedacted" JSONB,
    "rawBodyHash" TEXT,
    "processed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourierEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourierStatusOverride" (
    "id" TEXT NOT NULL,
    "consignmentId" TEXT NOT NULL,
    "fromStatus" "CourierStatus" NOT NULL,
    "toStatus" "CourierStatus" NOT NULL,
    "reason" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourierStatusOverride_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourierPayment" (
    "id" TEXT NOT NULL,
    "courierAccountId" TEXT NOT NULL,
    "providerPaymentId" TEXT NOT NULL,
    "paymentDate" TIMESTAMPTZ(3),
    "providerStatus" TEXT,
    "batchCollectedAmount" DECIMAL(14,2),
    "batchCharges" DECIMAL(14,2),
    "reportedPayoutAmount" DECIMAL(14,2),
    "correctedReceivedAmount" DECIMAL(14,2),
    "correctionReason" TEXT,
    "correctedById" TEXT,
    "correctedAt" TIMESTAMPTZ(3),
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "syncedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "providerSnapshot" JSONB,

    CONSTRAINT "CourierPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourierPaymentUnmatchedRow" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "providerConsignmentId" TEXT,
    "collectedAmount" DECIMAL(14,2),
    "codCharge" DECIMAL(14,2),
    "deliveryCharge" DECIMAL(14,2),
    "otherDeductions" DECIMAL(14,2),
    "snapshot" JSONB,

    CONSTRAINT "CourierPaymentUnmatchedRow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderPaymentAssociation" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "consignmentId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "collectedAmount" DECIMAL(14,2),
    "codCharge" DECIMAL(14,2),
    "deliveryCharge" DECIMAL(14,2),
    "otherDeductions" DECIMAL(14,2),
    "receivedAmount" DECIMAL(14,2),
    "matchedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderPaymentAssociation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InStorePayment" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "reference" TEXT,
    "paidAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorId" TEXT NOT NULL,
    "reversedAt" TIMESTAMPTZ(3),
    "reversalReason" TEXT,

    CONSTRAINT "InStorePayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderAdvancePayment" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "reference" TEXT,
    "actorId" TEXT NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reversedAt" TIMESTAMPTZ(3),
    "reversalReason" TEXT,

    CONSTRAINT "OrderAdvancePayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Expense" (
    "id" TEXT NOT NULL,
    "storeId" TEXT,
    "type" "ExpenseType" NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "expenseDate" DATE NOT NULL,
    "note" TEXT,
    "reference" TEXT,
    "attachmentUrl" TEXT,
    "createdById" TEXT NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountingBatch" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "status" "AccountingBatchStatus" NOT NULL DEFAULT 'DRAFT',
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "sourceType" TEXT NOT NULL,
    "totalAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "sourceSnapshot" JSONB NOT NULL,
    "createdById" TEXT NOT NULL,
    "finalizedById" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finalizedAt" TIMESTAMPTZ(3),
    "reversedById" TEXT,
    "reversedAt" TIMESTAMPTZ(3),
    "reversalReason" TEXT,

    CONSTRAINT "AccountingBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivityLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "actorName" TEXT,
    "storeId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "reason" TEXT,
    "before" JSONB,
    "after" JSONB,
    "operationId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivityLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "storeId" TEXT,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'INFO',
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "readAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdempotencyKey" (
    "id" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PROCESSING',
    "response" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3),

    CONSTRAINT "IdempotencyKey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReportExport" (
    "id" TEXT NOT NULL,
    "reportKey" TEXT NOT NULL,
    "filters" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "filePath" TEXT,
    "failure" TEXT,
    "requestedById" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMPTZ(3),

    CONSTRAINT "ReportExport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderCacheOutbox" (
    "id" TEXT NOT NULL,
    "aggregateId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMPTZ(3),

    CONSTRAINT "OrderCacheOutbox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReadyParcelBatch" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "status" "ReadyParcelStatus" NOT NULL DEFAULT 'ACTIVE',
    "currentPosition" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "completedAt" TIMESTAMPTZ(3),
    "completionSnapshot" JSONB,

    CONSTRAINT "ReadyParcelBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReadyParcelBatchOrder" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "decision" "ReadyParcelDecision" NOT NULL DEFAULT 'UNPROCESSED',
    "orderSnapshot" JSONB NOT NULL,
    "frozenAllocations" JSONB,
    "frozenAt" TIMESTAMPTZ(3),
    "orderVersion" INTEGER NOT NULL,

    CONSTRAINT "ReadyParcelBatchOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReadyParcelBatchEvent" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "orderId" TEXT,
    "action" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReadyParcelBatchEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EcommerceSite" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "publicBaseUrl" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "catalogueMode" "EcommerceCatalogueMode" NOT NULL DEFAULT 'ALL_ACTIVE',
    "orderStoreId" TEXT NOT NULL,
    "defaultDeliveryCharge" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "freeShippingThreshold" DECIMAL(14,2),
    "lowStockPolicy" TEXT NOT NULL DEFAULT 'REJECT',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "EcommerceSite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EcommerceSiteConfig" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "config" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "EcommerceSiteConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EcommerceSiteStore" (
    "siteId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,

    CONSTRAINT "EcommerceSiteStore_pkey" PRIMARY KEY ("siteId","storeId")
);

-- CreateTable
CREATE TABLE "EcommerceSiteProduct" (
    "siteId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "EcommerceSiteProduct_pkey" PRIMARY KEY ("siteId","productId")
);

-- CreateTable
CREATE TABLE "EcommerceApiCredential" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "secretHash" TEXT NOT NULL,
    "scopes" TEXT[],
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT NOT NULL,
    "lastUsedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3),

    CONSTRAINT "EcommerceApiCredential_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EcommerceCustomerAccount" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "email" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "EcommerceCustomerAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EcommerceCustomerSession" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "EcommerceCustomerSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EcommerceOrder" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "externalId" TEXT,
    "isTest" BOOLEAN NOT NULL DEFAULT false,
    "attribution" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EcommerceOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EcommerceIdempotencyRecord" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "response" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EcommerceIdempotencyRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EcommerceCart" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "contents" JSONB NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "EcommerceCart_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EcommerceCoupon" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "discountType" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "minimumSubtotal" DECIMAL(14,2),
    "startsAt" TIMESTAMPTZ(3),
    "endsAt" TIMESTAMPTZ(3),
    "maxUses" INTEGER,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "EcommerceCoupon_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EcommercePaymentConfig" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "enabledMethods" "EcommercePaymentMethod"[],
    "bkashEnvironment" TEXT,
    "encryptedCredentials" TEXT,
    "keyVersion" TEXT,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "EcommercePaymentConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EcommercePaymentAttempt" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "method" "EcommercePaymentMethod" NOT NULL,
    "status" "PaymentAttemptStatus" NOT NULL DEFAULT 'PENDING',
    "invoiceNumber" TEXT NOT NULL,
    "providerPaymentId" TEXT,
    "amount" DECIMAL(14,2) NOT NULL,
    "requestHash" TEXT,
    "responseSnapshot" JSONB,
    "verifiedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "configId" TEXT NOT NULL,

    CONSTRAINT "EcommercePaymentAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EcommerceTrackingConfig" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "settings" JSONB NOT NULL,
    "consentRequired" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "EcommerceTrackingConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EcommerceTrackingEvent" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "eventKey" TEXT NOT NULL,
    "eventName" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "consented" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EcommerceTrackingEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EcommerceTrackingLog" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextRunAt" TIMESTAMPTZ(3),
    "failure" TEXT,
    "deliveredAt" TIMESTAMPTZ(3),

    CONSTRAINT "EcommerceTrackingLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EcommerceVisitorSession" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "sessionHash" TEXT NOT NULL,
    "firstSeenAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMPTZ(3) NOT NULL,
    "consented" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "EcommerceVisitorSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EcommerceAnalyticsConfig" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "settings" JSONB NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "EcommerceAnalyticsConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BackgroundJob" (
    "id" TEXT NOT NULL,
    "queue" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "BackgroundJobStatus" NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 8,
    "nextRunAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leaseUntil" TIMESTAMPTZ(3),
    "lockToken" TEXT,
    "failure" TEXT,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "BackgroundJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_roleId_active_idx" ON "users"("roleId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_key" ON "sessions"("token");

-- CreateIndex
CREATE INDEX "sessions_userId_idx" ON "sessions"("userId");

-- CreateIndex
CREATE INDEX "accounts_userId_idx" ON "accounts"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_providerId_accountId_key" ON "accounts"("providerId", "accountId");

-- CreateIndex
CREATE INDEX "verifications_identifier_idx" ON "verifications"("identifier");

-- CreateIndex
CREATE UNIQUE INDEX "Role_name_key" ON "Role"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Permission_key_key" ON "Permission"("key");

-- CreateIndex
CREATE INDEX "RolePermission_permissionId_idx" ON "RolePermission"("permissionId");

-- CreateIndex
CREATE INDEX "UserStore_storeId_idx" ON "UserStore"("storeId");

-- CreateIndex
CREATE INDEX "Employee_name_active_idx" ON "Employee"("name", "active");

-- CreateIndex
CREATE UNIQUE INDEX "Store_code_key" ON "Store"("code");

-- CreateIndex
CREATE INDEX "Store_active_type_idx" ON "Store"("active", "type");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentSequence_storeId_kind_key" ON "DocumentSequence"("storeId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "BarcodeSequence_prefix_key" ON "BarcodeSequence"("prefix");

-- CreateIndex
CREATE INDEX "Supplier_name_active_idx" ON "Supplier"("name", "active");

-- CreateIndex
CREATE INDEX "Supplier_phone_idx" ON "Supplier"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "Category_name_key" ON "Category"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Brand_name_key" ON "Brand"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Attribute_name_key" ON "Attribute"("name");

-- CreateIndex
CREATE INDEX "AttributeValue_attributeId_idx" ON "AttributeValue"("attributeId");

-- CreateIndex
CREATE UNIQUE INDEX "AttributeValue_attributeId_value_key" ON "AttributeValue"("attributeId", "value");

-- CreateIndex
CREATE UNIQUE INDEX "Product_slug_key" ON "Product"("slug");

-- CreateIndex
CREATE INDEX "Product_title_active_idx" ON "Product"("title", "active");

-- CreateIndex
CREATE INDEX "Product_categoryId_active_idx" ON "Product"("categoryId", "active");

-- CreateIndex
CREATE INDEX "Product_brandId_active_idx" ON "Product"("brandId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "ProductVariant_sku_key" ON "ProductVariant"("sku");

-- CreateIndex
CREATE UNIQUE INDEX "ProductVariant_barcode_key" ON "ProductVariant"("barcode");

-- CreateIndex
CREATE INDEX "ProductVariant_productId_active_idx" ON "ProductVariant"("productId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "StockItem_variantId_key" ON "StockItem"("variantId");

-- CreateIndex
CREATE UNIQUE INDEX "StockItem_sku_key" ON "StockItem"("sku");

-- CreateIndex
CREATE UNIQUE INDEX "StockItem_barcode_key" ON "StockItem"("barcode");

-- CreateIndex
CREATE INDEX "StockItem_productId_active_idx" ON "StockItem"("productId", "active");

-- CreateIndex
CREATE INDEX "StockItem_sku_idx" ON "StockItem"("sku");

-- CreateIndex
CREATE INDEX "InventoryBalance_storeId_bucket_idx" ON "InventoryBalance"("storeId", "bucket");

-- CreateIndex
CREATE INDEX "InventoryBalance_stockItemId_storeId_idx" ON "InventoryBalance"("stockItemId", "storeId");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryBalance_stockItemId_storeId_bucket_key" ON "InventoryBalance"("stockItemId", "storeId", "bucket");

-- CreateIndex
CREATE INDEX "InventoryMovement_stockItemId_createdAt_idx" ON "InventoryMovement"("stockItemId", "createdAt");

-- CreateIndex
CREATE INDEX "InventoryMovement_sourceStoreId_createdAt_idx" ON "InventoryMovement"("sourceStoreId", "createdAt");

-- CreateIndex
CREATE INDEX "InventoryMovement_destinationStoreId_createdAt_idx" ON "InventoryMovement"("destinationStoreId", "createdAt");

-- CreateIndex
CREATE INDEX "InventoryMovement_origin_referenceId_idx" ON "InventoryMovement"("origin", "referenceId");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryMovement_operationId_idempotencyKey_key" ON "InventoryMovement"("operationId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryAdjustment_code_key" ON "InventoryAdjustment"("code");

-- CreateIndex
CREATE INDEX "InventoryAdjustment_storeId_status_createdAt_idx" ON "InventoryAdjustment"("storeId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "InventoryAdjustmentLine_adjustmentId_idx" ON "InventoryAdjustmentLine"("adjustmentId");

-- CreateIndex
CREATE UNIQUE INDEX "Transfer_code_key" ON "Transfer"("code");

-- CreateIndex
CREATE INDEX "Transfer_sourceStoreId_createdAt_idx" ON "Transfer"("sourceStoreId", "createdAt");

-- CreateIndex
CREATE INDEX "Transfer_destinationStoreId_createdAt_idx" ON "Transfer"("destinationStoreId", "createdAt");

-- CreateIndex
CREATE INDEX "TransferLine_transferId_idx" ON "TransferLine"("transferId");

-- CreateIndex
CREATE UNIQUE INDEX "TransferLine_transferId_stockItemId_key" ON "TransferLine"("transferId", "stockItemId");

-- CreateIndex
CREATE INDEX "InventoryRack_storeId_active_idx" ON "InventoryRack"("storeId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryRack_storeId_number_key" ON "InventoryRack"("storeId", "number");

-- CreateIndex
CREATE INDEX "RackStock_stockItemId_quantity_idx" ON "RackStock"("stockItemId", "quantity");

-- CreateIndex
CREATE UNIQUE INDEX "RackStock_rackId_stockItemId_key" ON "RackStock"("rackId", "stockItemId");

-- CreateIndex
CREATE INDEX "RackPending_storeId_status_createdAt_idx" ON "RackPending"("storeId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "RackPending_stockItemId_status_idx" ON "RackPending"("stockItemId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Purchase_code_key" ON "Purchase"("code");

-- CreateIndex
CREATE INDEX "Purchase_storeId_status_createdAt_idx" ON "Purchase"("storeId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Purchase_supplierId_createdAt_idx" ON "Purchase"("supplierId", "createdAt");

-- CreateIndex
CREATE INDEX "PurchaseLine_purchaseId_idx" ON "PurchaseLine"("purchaseId");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseLine_purchaseId_stockItemId_key" ON "PurchaseLine"("purchaseId", "stockItemId");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseReceipt_code_key" ON "PurchaseReceipt"("code");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseReceipt_idempotencyKey_key" ON "PurchaseReceipt"("idempotencyKey");

-- CreateIndex
CREATE INDEX "PurchaseReceipt_purchaseId_receivedAt_idx" ON "PurchaseReceipt"("purchaseId", "receivedAt");

-- CreateIndex
CREATE INDEX "PurchaseReceiptLine_purchaseLineId_idx" ON "PurchaseReceiptLine"("purchaseLineId");

-- CreateIndex
CREATE INDEX "Customer_name_idx" ON "Customer"("name");

-- CreateIndex
CREATE INDEX "Customer_phone_idx" ON "Customer"("phone");

-- CreateIndex
CREATE INDEX "CustomerAddress_customerId_idx" ON "CustomerAddress"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "Order_code_key" ON "Order"("code");

-- CreateIndex
CREATE INDEX "Order_storeId_status_createdAt_idx" ON "Order"("storeId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Order_storeId_orderDate_idx" ON "Order"("storeId", "orderDate");

-- CreateIndex
CREATE INDEX "Order_customerId_createdAt_idx" ON "Order"("customerId", "createdAt");

-- CreateIndex
CREATE INDEX "Order_courierStatus_settlementStatus_idx" ON "Order"("courierStatus", "settlementStatus");

-- CreateIndex
CREATE UNIQUE INDEX "Order_storeId_idempotencyKey_key" ON "Order"("storeId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "OrderLine_orderId_status_idx" ON "OrderLine"("orderId", "status");

-- CreateIndex
CREATE INDEX "OrderLine_stockItemId_status_idx" ON "OrderLine"("stockItemId", "status");

-- CreateIndex
CREATE INDEX "OrderStatusHistory_orderId_createdAt_idx" ON "OrderStatusHistory"("orderId", "createdAt");

-- CreateIndex
CREATE INDEX "OrderDeliveryLog_orderId_createdAt_idx" ON "OrderDeliveryLog"("orderId", "createdAt");

-- CreateIndex
CREATE INDEX "OrderLabel_orderId_type_idx" ON "OrderLabel"("orderId", "type");

-- CreateIndex
CREATE UNIQUE INDEX "ReturnEntry_code_key" ON "ReturnEntry"("code");

-- CreateIndex
CREATE INDEX "ReturnEntry_orderLineId_status_idx" ON "ReturnEntry"("orderLineId", "status");

-- CreateIndex
CREATE INDEX "ReturnEntry_expectedStoreId_status_idx" ON "ReturnEntry"("expectedStoreId", "status");

-- CreateIndex
CREATE INDEX "ExchangeLink_originalOrderLineId_status_idx" ON "ExchangeLink"("originalOrderLineId", "status");

-- CreateIndex
CREATE INDEX "ExchangeLink_replacementOrderId_idx" ON "ExchangeLink"("replacementOrderId");

-- CreateIndex
CREATE INDEX "Refund_orderId_createdAt_idx" ON "Refund"("orderId", "createdAt");

-- CreateIndex
CREATE INDEX "CourierConsignment_orderId_status_idx" ON "CourierConsignment"("orderId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "CourierConsignment_courierAccountId_stableReference_key" ON "CourierConsignment"("courierAccountId", "stableReference");

-- CreateIndex
CREATE UNIQUE INDEX "CourierConsignment_courierAccountId_providerConsignmentId_key" ON "CourierConsignment"("courierAccountId", "providerConsignmentId");

-- CreateIndex
CREATE INDEX "CourierEvent_consignmentId_createdAt_idx" ON "CourierEvent"("consignmentId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CourierEvent_consignmentId_providerEventId_key" ON "CourierEvent"("consignmentId", "providerEventId");

-- CreateIndex
CREATE INDEX "CourierPayment_paymentDate_verified_idx" ON "CourierPayment"("paymentDate", "verified");

-- CreateIndex
CREATE UNIQUE INDEX "CourierPayment_courierAccountId_providerPaymentId_key" ON "CourierPayment"("courierAccountId", "providerPaymentId");

-- CreateIndex
CREATE INDEX "CourierPaymentUnmatchedRow_paymentId_idx" ON "CourierPaymentUnmatchedRow"("paymentId");

-- CreateIndex
CREATE INDEX "OrderPaymentAssociation_orderId_paymentId_idx" ON "OrderPaymentAssociation"("orderId", "paymentId");

-- CreateIndex
CREATE UNIQUE INDEX "OrderPaymentAssociation_paymentId_consignmentId_key" ON "OrderPaymentAssociation"("paymentId", "consignmentId");

-- CreateIndex
CREATE INDEX "InStorePayment_orderId_paidAt_idx" ON "InStorePayment"("orderId", "paidAt");

-- CreateIndex
CREATE INDEX "OrderAdvancePayment_orderId_receivedAt_idx" ON "OrderAdvancePayment"("orderId", "receivedAt");

-- CreateIndex
CREATE INDEX "Expense_storeId_expenseDate_idx" ON "Expense"("storeId", "expenseDate");

-- CreateIndex
CREATE INDEX "Expense_type_expenseDate_idx" ON "Expense"("type", "expenseDate");

-- CreateIndex
CREATE UNIQUE INDEX "AccountingBatch_code_key" ON "AccountingBatch"("code");

-- CreateIndex
CREATE INDEX "AccountingBatch_status_periodStart_periodEnd_idx" ON "AccountingBatch"("status", "periodStart", "periodEnd");

-- CreateIndex
CREATE INDEX "ActivityLog_entityType_entityId_createdAt_idx" ON "ActivityLog"("entityType", "entityId", "createdAt");

-- CreateIndex
CREATE INDEX "ActivityLog_storeId_createdAt_idx" ON "ActivityLog"("storeId", "createdAt");

-- CreateIndex
CREATE INDEX "ActivityLog_userId_createdAt_idx" ON "ActivityLog"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_userId_readAt_createdAt_idx" ON "Notification"("userId", "readAt", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_storeId_resolved_idx" ON "Notification"("storeId", "resolved");

-- CreateIndex
CREATE INDEX "IdempotencyKey_expiresAt_idx" ON "IdempotencyKey"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "IdempotencyKey_scope_key_key" ON "IdempotencyKey"("scope", "key");

-- CreateIndex
CREATE INDEX "ReportExport_requestedById_createdAt_idx" ON "ReportExport"("requestedById", "createdAt");

-- CreateIndex
CREATE INDEX "ReportExport_status_createdAt_idx" ON "ReportExport"("status", "createdAt");

-- CreateIndex
CREATE INDEX "OrderCacheOutbox_processedAt_createdAt_idx" ON "OrderCacheOutbox"("processedAt", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ReadyParcelBatch_code_key" ON "ReadyParcelBatch"("code");

-- CreateIndex
CREATE INDEX "ReadyParcelBatch_storeId_status_updatedAt_idx" ON "ReadyParcelBatch"("storeId", "status", "updatedAt");

-- CreateIndex
CREATE INDEX "ReadyParcelBatchOrder_batchId_decision_sequence_idx" ON "ReadyParcelBatchOrder"("batchId", "decision", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "ReadyParcelBatchOrder_batchId_orderId_key" ON "ReadyParcelBatchOrder"("batchId", "orderId");

-- CreateIndex
CREATE UNIQUE INDEX "ReadyParcelBatchOrder_batchId_sequence_key" ON "ReadyParcelBatchOrder"("batchId", "sequence");

-- CreateIndex
CREATE INDEX "ReadyParcelBatchEvent_batchId_createdAt_idx" ON "ReadyParcelBatchEvent"("batchId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "EcommerceSite_slug_key" ON "EcommerceSite"("slug");

-- CreateIndex
CREATE INDEX "EcommerceSite_active_slug_idx" ON "EcommerceSite"("active", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "EcommerceSiteConfig_siteId_key" ON "EcommerceSiteConfig"("siteId");

-- CreateIndex
CREATE INDEX "EcommerceSiteStore_storeId_idx" ON "EcommerceSiteStore"("storeId");

-- CreateIndex
CREATE INDEX "EcommerceSiteProduct_productId_idx" ON "EcommerceSiteProduct"("productId");

-- CreateIndex
CREATE INDEX "EcommerceApiCredential_siteId_active_idx" ON "EcommerceApiCredential"("siteId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "EcommerceApiCredential_siteId_prefix_key" ON "EcommerceApiCredential"("siteId", "prefix");

-- CreateIndex
CREATE UNIQUE INDEX "EcommerceCustomerAccount_siteId_customerId_key" ON "EcommerceCustomerAccount"("siteId", "customerId");

-- CreateIndex
CREATE UNIQUE INDEX "EcommerceCustomerSession_tokenHash_key" ON "EcommerceCustomerSession"("tokenHash");

-- CreateIndex
CREATE INDEX "EcommerceCustomerSession_siteId_expiresAt_idx" ON "EcommerceCustomerSession"("siteId", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "EcommerceOrder_orderId_key" ON "EcommerceOrder"("orderId");

-- CreateIndex
CREATE INDEX "EcommerceOrder_siteId_createdAt_idx" ON "EcommerceOrder"("siteId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "EcommerceOrder_siteId_externalId_key" ON "EcommerceOrder"("siteId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "EcommerceIdempotencyRecord_siteId_key_key" ON "EcommerceIdempotencyRecord"("siteId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "EcommerceCart_tokenHash_key" ON "EcommerceCart"("tokenHash");

-- CreateIndex
CREATE INDEX "EcommerceCart_siteId_expiresAt_idx" ON "EcommerceCart"("siteId", "expiresAt");

-- CreateIndex
CREATE INDEX "EcommerceCoupon_siteId_active_idx" ON "EcommerceCoupon"("siteId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "EcommerceCoupon_siteId_code_key" ON "EcommerceCoupon"("siteId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "EcommercePaymentConfig_siteId_key" ON "EcommercePaymentConfig"("siteId");

-- CreateIndex
CREATE UNIQUE INDEX "EcommercePaymentAttempt_invoiceNumber_key" ON "EcommercePaymentAttempt"("invoiceNumber");

-- CreateIndex
CREATE INDEX "EcommercePaymentAttempt_siteId_orderId_status_idx" ON "EcommercePaymentAttempt"("siteId", "orderId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "EcommerceTrackingConfig_siteId_key" ON "EcommerceTrackingConfig"("siteId");

-- CreateIndex
CREATE INDEX "EcommerceTrackingEvent_siteId_createdAt_idx" ON "EcommerceTrackingEvent"("siteId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "EcommerceTrackingEvent_siteId_eventKey_key" ON "EcommerceTrackingEvent"("siteId", "eventKey");

-- CreateIndex
CREATE INDEX "EcommerceTrackingLog_status_nextRunAt_idx" ON "EcommerceTrackingLog"("status", "nextRunAt");

-- CreateIndex
CREATE UNIQUE INDEX "EcommerceTrackingLog_eventId_provider_key" ON "EcommerceTrackingLog"("eventId", "provider");

-- CreateIndex
CREATE INDEX "EcommerceVisitorSession_siteId_lastSeenAt_idx" ON "EcommerceVisitorSession"("siteId", "lastSeenAt");

-- CreateIndex
CREATE UNIQUE INDEX "EcommerceVisitorSession_siteId_sessionHash_key" ON "EcommerceVisitorSession"("siteId", "sessionHash");

-- CreateIndex
CREATE UNIQUE INDEX "EcommerceAnalyticsConfig_siteId_key" ON "EcommerceAnalyticsConfig"("siteId");

-- CreateIndex
CREATE UNIQUE INDEX "BackgroundJob_idempotencyKey_key" ON "BackgroundJob"("idempotencyKey");

-- CreateIndex
CREATE INDEX "BackgroundJob_queue_status_nextRunAt_idx" ON "BackgroundJob"("queue", "status", "nextRunAt");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_primaryStoreId_fkey" FOREIGN KEY ("primaryStoreId") REFERENCES "Store"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "Permission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserStore" ADD CONSTRAINT "UserStore_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserStore" ADD CONSTRAINT "UserStore_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttributeValue" ADD CONSTRAINT "AttributeValue_attributeId_fkey" FOREIGN KEY ("attributeId") REFERENCES "Attribute"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductImage" ADD CONSTRAINT "ProductImage_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAttribute" ADD CONSTRAINT "ProductAttribute_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAttribute" ADD CONSTRAINT "ProductAttribute_attributeId_fkey" FOREIGN KEY ("attributeId") REFERENCES "Attribute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAttributeValue" ADD CONSTRAINT "ProductAttributeValue_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAttributeValue" ADD CONSTRAINT "ProductAttributeValue_attributeValueId_fkey" FOREIGN KEY ("attributeValueId") REFERENCES "AttributeValue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductVariant" ADD CONSTRAINT "ProductVariant_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductVariantAttribute" ADD CONSTRAINT "ProductVariantAttribute_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductVariantAttribute" ADD CONSTRAINT "ProductVariantAttribute_attributeId_fkey" FOREIGN KEY ("attributeId") REFERENCES "Attribute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockItem" ADD CONSTRAINT "StockItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockItem" ADD CONSTRAINT "StockItem_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryBalance" ADD CONSTRAINT "InventoryBalance_stockItemId_fkey" FOREIGN KEY ("stockItemId") REFERENCES "StockItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryBalance" ADD CONSTRAINT "InventoryBalance_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_stockItemId_fkey" FOREIGN KEY ("stockItemId") REFERENCES "StockItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_sourceStoreId_fkey" FOREIGN KEY ("sourceStoreId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_destinationStoreId_fkey" FOREIGN KEY ("destinationStoreId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_orderLineId_fkey" FOREIGN KEY ("orderLineId") REFERENCES "OrderLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_purchaseLineId_fkey" FOREIGN KEY ("purchaseLineId") REFERENCES "PurchaseLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_purchaseReceiptLineId_fkey" FOREIGN KEY ("purchaseReceiptLineId") REFERENCES "PurchaseReceiptLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_adjustmentLineId_fkey" FOREIGN KEY ("adjustmentLineId") REFERENCES "InventoryAdjustmentLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_transferLineId_fkey" FOREIGN KEY ("transferLineId") REFERENCES "TransferLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_reversalOfId_fkey" FOREIGN KEY ("reversalOfId") REFERENCES "InventoryMovement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryAdjustment" ADD CONSTRAINT "InventoryAdjustment_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryAdjustmentLine" ADD CONSTRAINT "InventoryAdjustmentLine_adjustmentId_fkey" FOREIGN KEY ("adjustmentId") REFERENCES "InventoryAdjustment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryAdjustmentLine" ADD CONSTRAINT "InventoryAdjustmentLine_stockItemId_fkey" FOREIGN KEY ("stockItemId") REFERENCES "StockItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transfer" ADD CONSTRAINT "Transfer_sourceStoreId_fkey" FOREIGN KEY ("sourceStoreId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transfer" ADD CONSTRAINT "Transfer_destinationStoreId_fkey" FOREIGN KEY ("destinationStoreId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransferLine" ADD CONSTRAINT "TransferLine_transferId_fkey" FOREIGN KEY ("transferId") REFERENCES "Transfer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransferLine" ADD CONSTRAINT "TransferLine_stockItemId_fkey" FOREIGN KEY ("stockItemId") REFERENCES "StockItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryRack" ADD CONSTRAINT "InventoryRack_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RackStock" ADD CONSTRAINT "RackStock_rackId_fkey" FOREIGN KEY ("rackId") REFERENCES "InventoryRack"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RackStock" ADD CONSTRAINT "RackStock_stockItemId_fkey" FOREIGN KEY ("stockItemId") REFERENCES "StockItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RackPending" ADD CONSTRAINT "RackPending_stockItemId_fkey" FOREIGN KEY ("stockItemId") REFERENCES "StockItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RackPending" ADD CONSTRAINT "RackPending_movementId_fkey" FOREIGN KEY ("movementId") REFERENCES "InventoryMovement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RackPending" ADD CONSTRAINT "RackPending_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseLine" ADD CONSTRAINT "PurchaseLine_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "Purchase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseLine" ADD CONSTRAINT "PurchaseLine_stockItemId_fkey" FOREIGN KEY ("stockItemId") REFERENCES "StockItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseReceipt" ADD CONSTRAINT "PurchaseReceipt_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "Purchase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseReceiptLine" ADD CONSTRAINT "PurchaseReceiptLine_receiptId_fkey" FOREIGN KEY ("receiptId") REFERENCES "PurchaseReceipt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseReceiptLine" ADD CONSTRAINT "PurchaseReceiptLine_purchaseLineId_fkey" FOREIGN KEY ("purchaseLineId") REFERENCES "PurchaseLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerAddress" ADD CONSTRAINT "CustomerAddress_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_exchangeOfOrderId_fkey" FOREIGN KEY ("exchangeOfOrderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderLine" ADD CONSTRAINT "OrderLine_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderLine" ADD CONSTRAINT "OrderLine_stockItemId_fkey" FOREIGN KEY ("stockItemId") REFERENCES "StockItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderLine" ADD CONSTRAINT "OrderLine_parentLineId_fkey" FOREIGN KEY ("parentLineId") REFERENCES "OrderLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderStatusHistory" ADD CONSTRAINT "OrderStatusHistory_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderDeliveryLog" ADD CONSTRAINT "OrderDeliveryLog_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderLabel" ADD CONSTRAINT "OrderLabel_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReturnEntry" ADD CONSTRAINT "ReturnEntry_orderLineId_fkey" FOREIGN KEY ("orderLineId") REFERENCES "OrderLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReturnEntry" ADD CONSTRAINT "ReturnEntry_expectedStoreId_fkey" FOREIGN KEY ("expectedStoreId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExchangeLink" ADD CONSTRAINT "ExchangeLink_originalOrderLineId_fkey" FOREIGN KEY ("originalOrderLineId") REFERENCES "OrderLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExchangeLink" ADD CONSTRAINT "ExchangeLink_replacementOrderId_fkey" FOREIGN KEY ("replacementOrderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourierConsignment" ADD CONSTRAINT "CourierConsignment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourierConsignment" ADD CONSTRAINT "CourierConsignment_courierAccountId_fkey" FOREIGN KEY ("courierAccountId") REFERENCES "CourierAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourierEvent" ADD CONSTRAINT "CourierEvent_consignmentId_fkey" FOREIGN KEY ("consignmentId") REFERENCES "CourierConsignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourierStatusOverride" ADD CONSTRAINT "CourierStatusOverride_consignmentId_fkey" FOREIGN KEY ("consignmentId") REFERENCES "CourierConsignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourierPayment" ADD CONSTRAINT "CourierPayment_courierAccountId_fkey" FOREIGN KEY ("courierAccountId") REFERENCES "CourierAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourierPaymentUnmatchedRow" ADD CONSTRAINT "CourierPaymentUnmatchedRow_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "CourierPayment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderPaymentAssociation" ADD CONSTRAINT "OrderPaymentAssociation_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "CourierPayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderPaymentAssociation" ADD CONSTRAINT "OrderPaymentAssociation_consignmentId_fkey" FOREIGN KEY ("consignmentId") REFERENCES "CourierConsignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderPaymentAssociation" ADD CONSTRAINT "OrderPaymentAssociation_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InStorePayment" ADD CONSTRAINT "InStorePayment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderAdvancePayment" ADD CONSTRAINT "OrderAdvancePayment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportExport" ADD CONSTRAINT "ReportExport_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReadyParcelBatchOrder" ADD CONSTRAINT "ReadyParcelBatchOrder_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "ReadyParcelBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReadyParcelBatchEvent" ADD CONSTRAINT "ReadyParcelBatchEvent_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "ReadyParcelBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcommerceSite" ADD CONSTRAINT "EcommerceSite_orderStoreId_fkey" FOREIGN KEY ("orderStoreId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcommerceSiteConfig" ADD CONSTRAINT "EcommerceSiteConfig_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "EcommerceSite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcommerceSiteStore" ADD CONSTRAINT "EcommerceSiteStore_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "EcommerceSite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcommerceSiteStore" ADD CONSTRAINT "EcommerceSiteStore_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcommerceSiteProduct" ADD CONSTRAINT "EcommerceSiteProduct_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "EcommerceSite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcommerceSiteProduct" ADD CONSTRAINT "EcommerceSiteProduct_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcommerceApiCredential" ADD CONSTRAINT "EcommerceApiCredential_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "EcommerceSite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcommerceCustomerAccount" ADD CONSTRAINT "EcommerceCustomerAccount_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "EcommerceSite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcommerceCustomerSession" ADD CONSTRAINT "EcommerceCustomerSession_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "EcommerceSite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcommerceOrder" ADD CONSTRAINT "EcommerceOrder_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "EcommerceSite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcommerceIdempotencyRecord" ADD CONSTRAINT "EcommerceIdempotencyRecord_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "EcommerceSite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcommerceCart" ADD CONSTRAINT "EcommerceCart_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "EcommerceSite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcommerceCoupon" ADD CONSTRAINT "EcommerceCoupon_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "EcommerceSite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcommercePaymentConfig" ADD CONSTRAINT "EcommercePaymentConfig_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "EcommerceSite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcommercePaymentAttempt" ADD CONSTRAINT "EcommercePaymentAttempt_configId_fkey" FOREIGN KEY ("configId") REFERENCES "EcommercePaymentConfig"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcommerceTrackingConfig" ADD CONSTRAINT "EcommerceTrackingConfig_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "EcommerceSite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcommerceTrackingEvent" ADD CONSTRAINT "EcommerceTrackingEvent_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "EcommerceSite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcommerceTrackingLog" ADD CONSTRAINT "EcommerceTrackingLog_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "EcommerceSite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcommerceTrackingLog" ADD CONSTRAINT "EcommerceTrackingLog_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "EcommerceTrackingEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcommerceVisitorSession" ADD CONSTRAINT "EcommerceVisitorSession_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "EcommerceSite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcommerceAnalyticsConfig" ADD CONSTRAINT "EcommerceAnalyticsConfig_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "EcommerceSite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Defense-in-depth invariants. Business services also validate these rules and
-- acquire deterministic transaction locks before mutating inventory.
ALTER TABLE "InventoryBalance"
  ADD CONSTRAINT "InventoryBalance_quantity_nonnegative_check" CHECK ("quantity" >= 0);

ALTER TABLE "InventoryMovement"
  ADD CONSTRAINT "InventoryMovement_quantity_positive_check" CHECK ("quantity" > 0),
  ADD CONSTRAINT "InventoryMovement_balance_sides_check" CHECK (
    ("sourceBucket" IS NULL) = ("sourceStoreId" IS NULL)
    AND ("destinationBucket" IS NULL) = ("destinationStoreId" IS NULL)
    AND ("sourceBucket" IS NOT NULL OR "destinationBucket" IS NOT NULL)
  ),
  ADD CONSTRAINT "InventoryMovement_balance_after_nonnegative_check" CHECK (
    ("sourceBalanceAfter" IS NULL OR "sourceBalanceAfter" >= 0)
    AND ("destinationBalanceAfter" IS NULL OR "destinationBalanceAfter" >= 0)
  ),
  ADD CONSTRAINT "InventoryMovement_store_scope_check" CHECK (
    "type" = 'TRANSFER'
    OR "sourceStoreId" IS NULL
    OR "destinationStoreId" IS NULL
    OR "sourceStoreId" = "destinationStoreId"
  ),
  ADD CONSTRAINT "InventoryMovement_transfer_scope_check" CHECK (
    "type" <> 'TRANSFER'
    OR (
      "sourceBucket" = 'AVAILABLE'
      AND "destinationBucket" = 'AVAILABLE'
      AND "sourceStoreId" IS NOT NULL
      AND "destinationStoreId" IS NOT NULL
      AND "sourceStoreId" <> "destinationStoreId"
    )
  ),
  ADD CONSTRAINT "InventoryMovement_typed_reference_check" CHECK (
    CASE "origin"
      WHEN 'ORDER' THEN
        "orderLineId" IS NOT NULL AND "purchaseLineId" IS NULL AND "purchaseReceiptLineId" IS NULL
        AND "adjustmentLineId" IS NULL AND "transferLineId" IS NULL
      WHEN 'PURCHASE' THEN
        "orderLineId" IS NULL AND "purchaseLineId" IS NOT NULL AND "adjustmentLineId" IS NULL
        AND "transferLineId" IS NULL
        AND (("type" IN ('PURCHASE_RECEIPT', 'PURCHASE_EXTRA_RECEIPT') AND "purchaseReceiptLineId" IS NOT NULL)
          OR ("type" NOT IN ('PURCHASE_RECEIPT', 'PURCHASE_EXTRA_RECEIPT') AND "purchaseReceiptLineId" IS NULL))
      WHEN 'ADJUSTMENT' THEN
        "orderLineId" IS NULL AND "purchaseLineId" IS NULL AND "purchaseReceiptLineId" IS NULL
        AND "adjustmentLineId" IS NOT NULL AND "transferLineId" IS NULL
      WHEN 'TRANSFER' THEN
        "orderLineId" IS NULL AND "purchaseLineId" IS NULL AND "purchaseReceiptLineId" IS NULL
        AND "adjustmentLineId" IS NULL AND "transferLineId" IS NOT NULL
    END
  ),
  ADD CONSTRAINT "InventoryMovement_type_origin_check" CHECK (
    "type" = 'REVERSAL'
    OR ("type" IN ('PURCHASE_ORDER', 'PURCHASE_RECEIPT', 'PURCHASE_EXTRA_RECEIPT', 'PURCHASE_LOST', 'PURCHASE_CANCEL') AND "origin" = 'PURCHASE')
    OR ("type" IN ('ORDER_RESERVE', 'ORDER_RELEASE', 'ORDER_DISPATCH', 'ORDER_DELIVER', 'ORDER_RETURN_START', 'COURIER_RETURN_START', 'RETURN_RECEIPT', 'COUNTER_SALE') AND "origin" = 'ORDER')
    OR ("type" IN ('ADJUSTMENT', 'DAMAGE', 'DAMAGE_RECOVERY') AND "origin" = 'ADJUSTMENT')
    OR ("type" = 'TRANSFER' AND "origin" = 'TRANSFER')
  ),
  ADD CONSTRAINT "InventoryMovement_bucket_pair_check" CHECK (
    CASE "type"
      WHEN 'PURCHASE_ORDER' THEN "sourceBucket" IS NULL AND "destinationBucket" IS NOT DISTINCT FROM 'IN_AIR'::"InventoryBucket"
      WHEN 'PURCHASE_RECEIPT' THEN "sourceBucket" IS NOT DISTINCT FROM 'IN_AIR'::"InventoryBucket" AND "destinationBucket" IS NOT DISTINCT FROM 'AVAILABLE'::"InventoryBucket"
      WHEN 'PURCHASE_EXTRA_RECEIPT' THEN "sourceBucket" IS NULL AND "destinationBucket" IS NOT DISTINCT FROM 'AVAILABLE'::"InventoryBucket"
      WHEN 'PURCHASE_LOST' THEN "sourceBucket" IS NOT DISTINCT FROM 'IN_AIR'::"InventoryBucket" AND "destinationBucket" IS NOT DISTINCT FROM 'LOST_IN_AIR'::"InventoryBucket"
      WHEN 'PURCHASE_CANCEL' THEN "destinationBucket" IS NULL AND "sourceBucket" IN ('IN_AIR', 'AVAILABLE', 'LOST_IN_AIR')
      WHEN 'ORDER_RESERVE' THEN "sourceBucket" IS NOT DISTINCT FROM 'AVAILABLE'::"InventoryBucket" AND "destinationBucket" IS NOT DISTINCT FROM 'BOOKED'::"InventoryBucket"
      WHEN 'ORDER_RELEASE' THEN "sourceBucket" IS NOT DISTINCT FROM 'BOOKED'::"InventoryBucket" AND "destinationBucket" IS NOT DISTINCT FROM 'AVAILABLE'::"InventoryBucket"
      WHEN 'ORDER_DISPATCH' THEN "sourceBucket" IS NOT DISTINCT FROM 'BOOKED'::"InventoryBucket" AND "destinationBucket" IS NOT DISTINCT FROM 'OUTGOING_TRANSIT'::"InventoryBucket"
      WHEN 'ORDER_DELIVER' THEN "sourceBucket" IS NOT DISTINCT FROM 'OUTGOING_TRANSIT'::"InventoryBucket" AND "destinationBucket" IS NOT DISTINCT FROM 'COMPLETE'::"InventoryBucket"
      WHEN 'ORDER_RETURN_START' THEN "sourceBucket" IS NOT DISTINCT FROM 'COMPLETE'::"InventoryBucket" AND "destinationBucket" IS NOT DISTINCT FROM 'INCOMING_TRANSIT'::"InventoryBucket"
      WHEN 'COURIER_RETURN_START' THEN "sourceBucket" IS NOT DISTINCT FROM 'OUTGOING_TRANSIT'::"InventoryBucket" AND "destinationBucket" IS NOT DISTINCT FROM 'INCOMING_TRANSIT'::"InventoryBucket"
      WHEN 'RETURN_RECEIPT' THEN "sourceBucket" IS NOT DISTINCT FROM 'INCOMING_TRANSIT'::"InventoryBucket" AND "destinationBucket" IN ('AVAILABLE', 'DAMAGED', 'LOST')
      WHEN 'COUNTER_SALE' THEN "sourceBucket" IS NOT DISTINCT FROM 'AVAILABLE'::"InventoryBucket" AND "destinationBucket" IS NOT DISTINCT FROM 'COMPLETE'::"InventoryBucket"
      WHEN 'ADJUSTMENT' THEN
        ("sourceBucket" IS NULL AND "destinationBucket" IS NOT DISTINCT FROM 'AVAILABLE'::"InventoryBucket")
        OR ("sourceBucket" IS NOT DISTINCT FROM 'AVAILABLE'::"InventoryBucket" AND "destinationBucket" IS NULL)
        OR ("sourceBucket" IS NOT DISTINCT FROM 'AVAILABLE'::"InventoryBucket" AND "destinationBucket" IS NOT DISTINCT FROM 'DAMAGED'::"InventoryBucket")
        OR ("sourceBucket" IS NOT DISTINCT FROM 'DAMAGED'::"InventoryBucket" AND "destinationBucket" IS NOT DISTINCT FROM 'AVAILABLE'::"InventoryBucket")
      WHEN 'DAMAGE' THEN "sourceBucket" IS NOT DISTINCT FROM 'AVAILABLE'::"InventoryBucket" AND "destinationBucket" IS NOT DISTINCT FROM 'DAMAGED'::"InventoryBucket"
      WHEN 'DAMAGE_RECOVERY' THEN "sourceBucket" IS NOT DISTINCT FROM 'DAMAGED'::"InventoryBucket" AND "destinationBucket" IS NOT DISTINCT FROM 'AVAILABLE'::"InventoryBucket"
      WHEN 'TRANSFER' THEN "sourceBucket" IS NOT DISTINCT FROM 'AVAILABLE'::"InventoryBucket" AND "destinationBucket" IS NOT DISTINCT FROM 'AVAILABLE'::"InventoryBucket"
      WHEN 'REVERSAL' THEN TRUE
    END
  );

ALTER TABLE "PurchaseLine"
  ADD CONSTRAINT "PurchaseLine_quantity_identity_check" CHECK (
    "orderedQty" > 0 AND "receivedQty" >= 0 AND "lostQty" >= 0
    AND "receivedQty" + "lostQty" <= "orderedQty"
  ),
  ADD CONSTRAINT "PurchaseLine_unit_cost_nonnegative_check" CHECK ("unitCost" >= 0);

ALTER TABLE "PurchaseReceiptLine"
  ADD CONSTRAINT "PurchaseReceiptLine_quantities_check" CHECK (
    "receivedQty" >= 0 AND "extraQty" >= 0 AND ("receivedQty" > 0 OR "extraQty" > 0)
  ),
  ADD CONSTRAINT "PurchaseReceiptLine_unit_cost_nonnegative_check" CHECK ("unitCost" >= 0);

ALTER TABLE "StockItem"
  ADD CONSTRAINT "StockItem_prices_nonnegative_check" CHECK ("price" >= 0 AND ("currentCost" IS NULL OR "currentCost" >= 0));

ALTER TABLE "ProductVariant"
  ADD CONSTRAINT "ProductVariant_prices_nonnegative_check" CHECK ("price" >= 0 AND ("currentCost" IS NULL OR "currentCost" >= 0));

ALTER TABLE "OrderLine"
  ADD CONSTRAINT "OrderLine_quantity_positive_check" CHECK ("quantity" > 0),
  ADD CONSTRAINT "OrderLine_amounts_check" CHECK (
    "unitPrice" >= 0 AND "lineDiscount" >= 0
    AND "lineDiscount" <= "unitPrice" * "quantity"
    AND "lineTotal" = "unitPrice" * "quantity" - "lineDiscount"
    AND ("historicalUnitCost" IS NULL OR "historicalUnitCost" >= 0)
  );

ALTER TABLE "Order"
  ADD CONSTRAINT "Order_amounts_nonnegative_check" CHECK (
    "subtotal" >= 0 AND "lineDiscountTotal" >= 0 AND "orderDiscount" >= 0
    AND "deliveryCharge" >= 0 AND "customerCollectable" >= 0
    AND "advanceAmount" >= 0 AND "inStoreCollected" >= 0
    AND ("courierCollected" IS NULL OR "courierCollected" >= 0)
    AND ("codCharge" IS NULL OR "codCharge" >= 0)
    AND ("courierDeliveryCharge" IS NULL OR "courierDeliveryCharge" >= 0)
  ),
  ADD CONSTRAINT "Order_total_consistency_check" CHECK (
    "lineDiscountTotal" <= "subtotal"
    AND "orderDiscount" <= "subtotal" - "lineDiscountTotal"
    AND "customerCollectable" = "subtotal" - "lineDiscountTotal" - "orderDiscount" + "deliveryCharge"
  );

ALTER TABLE "InventoryAdjustmentLine"
  ADD CONSTRAINT "InventoryAdjustmentLine_quantity_positive_check" CHECK ("quantity" > 0);

ALTER TABLE "TransferLine"
  ADD CONSTRAINT "TransferLine_quantity_positive_check" CHECK ("quantity" > 0);

ALTER TABLE "RackStock"
  ADD CONSTRAINT "RackStock_quantity_nonnegative_check" CHECK ("quantity" >= 0);

ALTER TABLE "RackPending"
  ADD CONSTRAINT "RackPending_quantities_check" CHECK (
    "quantity" > 0 AND "completedQty" >= 0 AND "completedQty" <= "quantity"
  );

ALTER TABLE "Transfer"
  ADD CONSTRAINT "Transfer_stores_distinct_check" CHECK ("sourceStoreId" <> "destinationStoreId");

ALTER TABLE "ReturnEntry"
  ADD CONSTRAINT "ReturnEntry_quantity_positive_check" CHECK ("quantity" > 0);

ALTER TABLE "Refund"
  ADD CONSTRAINT "Refund_amount_positive_check" CHECK ("amount" > 0);

ALTER TABLE "InStorePayment"
  ADD CONSTRAINT "InStorePayment_amount_positive_check" CHECK ("amount" > 0);

ALTER TABLE "OrderAdvancePayment"
  ADD CONSTRAINT "OrderAdvancePayment_amount_positive_check" CHECK ("amount" > 0);

ALTER TABLE "Expense"
  ADD CONSTRAINT "Expense_amount_nonnegative_check" CHECK ("amount" >= 0);

ALTER TABLE "CourierPayment"
  ADD CONSTRAINT "CourierPayment_amounts_nonnegative_check" CHECK (
    ("batchCollectedAmount" IS NULL OR "batchCollectedAmount" >= 0)
    AND ("batchCharges" IS NULL OR "batchCharges" >= 0)
    AND ("reportedPayoutAmount" IS NULL OR "reportedPayoutAmount" >= 0)
    AND ("correctedReceivedAmount" IS NULL OR "correctedReceivedAmount" >= 0)
  );

ALTER TABLE "CourierPaymentUnmatchedRow"
  ADD CONSTRAINT "CourierPaymentUnmatchedRow_amounts_nonnegative_check" CHECK (
    ("collectedAmount" IS NULL OR "collectedAmount" >= 0)
    AND ("codCharge" IS NULL OR "codCharge" >= 0)
    AND ("deliveryCharge" IS NULL OR "deliveryCharge" >= 0)
    AND ("otherDeductions" IS NULL OR "otherDeductions" >= 0)
  );

ALTER TABLE "OrderPaymentAssociation"
  ADD CONSTRAINT "OrderPaymentAssociation_amounts_nonnegative_check" CHECK (
    ("collectedAmount" IS NULL OR "collectedAmount" >= 0)
    AND ("codCharge" IS NULL OR "codCharge" >= 0)
    AND ("deliveryCharge" IS NULL OR "deliveryCharge" >= 0)
    AND ("otherDeductions" IS NULL OR "otherDeductions" >= 0)
    AND ("receivedAmount" IS NULL OR "receivedAmount" >= 0)
  );
