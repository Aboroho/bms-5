-- Existing associations remain active. Resolve duplicate historical settlements
-- before applying this migration; do not silently discard payout history.
ALTER TABLE "OrderPaymentAssociation"
  ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;

-- Partial uniqueness permits historical inactive associations while preventing
-- a consignment or order from being settled by two active payout batches.
CREATE UNIQUE INDEX "OrderPaymentAssociation_active_consignment_key"
  ON "OrderPaymentAssociation" ("consignmentId")
  WHERE "active" = true;

CREATE UNIQUE INDEX "OrderPaymentAssociation_active_order_key"
  ON "OrderPaymentAssociation" ("orderId")
  WHERE "active" = true;
