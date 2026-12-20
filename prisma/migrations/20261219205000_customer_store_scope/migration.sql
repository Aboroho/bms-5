CREATE TABLE "CustomerStore" (
    "customerId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerStore_pkey" PRIMARY KEY ("customerId", "storeId")
);

CREATE INDEX "CustomerStore_storeId_createdAt_idx" ON "CustomerStore"("storeId", "createdAt");

ALTER TABLE "CustomerStore"
    ADD CONSTRAINT "CustomerStore_customerId_fkey"
    FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CustomerStore"
    ADD CONSTRAINT "CustomerStore_storeId_fkey"
    FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "CustomerStore" ("customerId", "storeId")
SELECT DISTINCT "customerId", "storeId"
FROM "Order"
WHERE "customerId" IS NOT NULL
ON CONFLICT ("customerId", "storeId") DO NOTHING;
