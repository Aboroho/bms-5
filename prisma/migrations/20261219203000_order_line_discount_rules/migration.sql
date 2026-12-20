ALTER TABLE "OrderLine"
  ADD COLUMN "lineDiscountKind" "DiscountKind" NOT NULL DEFAULT 'FIXED',
  ADD COLUMN "lineDiscountInput" DECIMAL(14, 2) NOT NULL DEFAULT 0;
