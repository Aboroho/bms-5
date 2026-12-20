ALTER TABLE "ReadyParcelBatchOrder"
    ADD CONSTRAINT "ReadyParcelBatchOrder_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "ReadyParcelBatchOrder_orderId_idx" ON "ReadyParcelBatchOrder"("orderId");
