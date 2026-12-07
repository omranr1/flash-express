-- CreateEnum
CREATE TYPE "Role" AS ENUM ('CUSTOMER', 'ADMIN');

-- CreateEnum
CREATE TYPE "RequestStatus" AS ENUM ('PENDING_QUOTE', 'QUOTED', 'PAID', 'PURCHASED', 'SELLER_SHIPPED', 'AT_CHINA_WAREHOUSE', 'AWAITING_SHIPPING_PAYMENT', 'SHIPPING_PAID', 'IN_TRANSIT', 'ARRIVED_LIBYA', 'DELIVERED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ShippingMode" AS ENUM ('FLASH', 'OWN_AGENT');

-- CreateEnum
CREATE TYPE "ProductSource" AS ENUM ('TAOBAO', 'TMALL', 'ALIBABA_1688');

-- CreateEnum
CREATE TYPE "TopUpStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "WalletTxType" AS ENUM ('TOP_UP', 'ORDER_PAYMENT', 'SHIPPING_PAYMENT', 'PRICE_ADJUSTMENT', 'REFUND', 'MANUAL_CREDIT', 'MANUAL_DEBIT');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'CUSTOMER',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "tokenVersion" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Wallet" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "balance" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Wallet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WalletTransaction" (
    "id" UUID NOT NULL,
    "walletId" UUID NOT NULL,
    "type" "WalletTxType" NOT NULL,
    "amount" DECIMAL(14,3) NOT NULL,
    "balanceAfter" DECIMAL(14,3) NOT NULL,
    "note" VARCHAR(300),
    "requestId" UUID,
    "topUpId" UUID,
    "actorId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WalletTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentMethod" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "details" VARCHAR(1000) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentMethod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TopUpRequest" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "userId" UUID NOT NULL,
    "methodId" UUID NOT NULL,
    "amount" DECIMAL(14,3) NOT NULL,
    "status" "TopUpStatus" NOT NULL DEFAULT 'PENDING',
    "note" VARCHAR(500),
    "receiptId" UUID NOT NULL,
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMP(3),
    "rejectReason" VARCHAR(300),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TopUpRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoredFile" (
    "id" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "mimeType" VARCHAR(100) NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoredFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShippingCompany" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "pricePerKgUsd" DECIMAL(14,2) NOT NULL,
    "costPerKgUsd" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "minWeightKg" DECIMAL(10,3) NOT NULL DEFAULT 0,
    "estimatedDays" VARCHAR(40),
    "notes" VARCHAR(500),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShippingCompany_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "marginPercent" DECIMAL(5,2) NOT NULL,
    "minProfitCny" DECIMAL(14,2) NOT NULL,
    "defaultDomesticShippingCny" DECIMAL(14,2) NOT NULL,
    "cnyToLyd" DECIMAL(14,6) NOT NULL,
    "usdToLyd" DECIMAL(14,6) NOT NULL,
    "quoteValidityHours" INTEGER NOT NULL,
    "supportPhone" VARCHAR(40),
    "chinaWarehouseAddress" VARCHAR(1000),
    "terms" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BuyRequest" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "userId" UUID NOT NULL,
    "status" "RequestStatus" NOT NULL DEFAULT 'PENDING_QUOTE',
    "shippingMode" "ShippingMode" NOT NULL,
    "shippingCompanyId" UUID,
    "agentName" VARCHAR(120),
    "agentCode" VARCHAR(120),
    "note" VARCHAR(1000),
    "adminNote" VARCHAR(1000),
    "marginPercent" DECIMAL(5,2),
    "minProfitCny" DECIMAL(14,2),
    "cnyToLyd" DECIMAL(14,6),
    "productsCny" DECIMAL(14,2),
    "domesticShippingCny" DECIMAL(14,2),
    "profitCny" DECIMAL(14,2),
    "totalLyd" DECIMAL(14,3),
    "quotedAt" TIMESTAMP(3),
    "quoteExpiresAt" TIMESTAMP(3),
    "termsAcceptedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "weightKg" DECIMAL(10,3),
    "chargeableKg" DECIMAL(10,3),
    "shippingPricePerKgUsd" DECIMAL(14,2),
    "usdToLyd" DECIMAL(14,6),
    "shippingLyd" DECIMAL(14,3),
    "shippingPaidAt" TIMESTAMP(3),
    "cancelReason" VARCHAR(300),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BuyRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RequestSeller" (
    "id" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "domesticShippingCny" DECIMAL(14,2) NOT NULL,
    "trackingNumber" VARCHAR(100),

    CONSTRAINT "RequestSeller_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BuyRequestItem" (
    "id" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "sellerId" UUID,
    "position" INTEGER NOT NULL,
    "url" VARCHAR(2000) NOT NULL,
    "source" "ProductSource" NOT NULL,
    "title" VARCHAR(200),
    "variant" VARCHAR(200),
    "quantity" INTEGER NOT NULL,
    "customerPriceCny" DECIMAL(14,2),
    "unitPriceCny" DECIMAL(14,2),
    "note" VARCHAR(500),

    CONSTRAINT "BuyRequestItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RequestEvent" (
    "id" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "status" "RequestStatus" NOT NULL,
    "note" VARCHAR(500),
    "actorId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RequestEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- CreateIndex
CREATE INDEX "User_role_createdAt_idx" ON "User"("role", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Wallet_userId_key" ON "Wallet"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "WalletTransaction_topUpId_key" ON "WalletTransaction"("topUpId");

-- CreateIndex
CREATE INDEX "WalletTransaction_walletId_createdAt_idx" ON "WalletTransaction"("walletId", "createdAt");

-- CreateIndex
CREATE INDEX "WalletTransaction_requestId_idx" ON "WalletTransaction"("requestId");

-- CreateIndex
CREATE INDEX "WalletTransaction_type_createdAt_idx" ON "WalletTransaction"("type", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TopUpRequest_number_key" ON "TopUpRequest"("number");

-- CreateIndex
CREATE UNIQUE INDEX "TopUpRequest_receiptId_key" ON "TopUpRequest"("receiptId");

-- CreateIndex
CREATE INDEX "TopUpRequest_status_createdAt_idx" ON "TopUpRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "TopUpRequest_userId_createdAt_idx" ON "TopUpRequest"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "BuyRequest_number_key" ON "BuyRequest"("number");

-- CreateIndex
CREATE INDEX "BuyRequest_userId_createdAt_idx" ON "BuyRequest"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "BuyRequest_status_updatedAt_idx" ON "BuyRequest"("status", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "RequestSeller_requestId_name_key" ON "RequestSeller"("requestId", "name");

-- CreateIndex
CREATE INDEX "BuyRequestItem_requestId_position_idx" ON "BuyRequestItem"("requestId", "position");

-- CreateIndex
CREATE INDEX "RequestEvent_requestId_createdAt_idx" ON "RequestEvent"("requestId", "createdAt");

-- AddForeignKey
ALTER TABLE "Wallet" ADD CONSTRAINT "Wallet_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WalletTransaction" ADD CONSTRAINT "WalletTransaction_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "Wallet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WalletTransaction" ADD CONSTRAINT "WalletTransaction_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "BuyRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WalletTransaction" ADD CONSTRAINT "WalletTransaction_topUpId_fkey" FOREIGN KEY ("topUpId") REFERENCES "TopUpRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WalletTransaction" ADD CONSTRAINT "WalletTransaction_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TopUpRequest" ADD CONSTRAINT "TopUpRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TopUpRequest" ADD CONSTRAINT "TopUpRequest_methodId_fkey" FOREIGN KEY ("methodId") REFERENCES "PaymentMethod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TopUpRequest" ADD CONSTRAINT "TopUpRequest_receiptId_fkey" FOREIGN KEY ("receiptId") REFERENCES "StoredFile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TopUpRequest" ADD CONSTRAINT "TopUpRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyRequest" ADD CONSTRAINT "BuyRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyRequest" ADD CONSTRAINT "BuyRequest_shippingCompanyId_fkey" FOREIGN KEY ("shippingCompanyId") REFERENCES "ShippingCompany"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestSeller" ADD CONSTRAINT "RequestSeller_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "BuyRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyRequestItem" ADD CONSTRAINT "BuyRequestItem_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "BuyRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyRequestItem" ADD CONSTRAINT "BuyRequestItem_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "RequestSeller"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestEvent" ADD CONSTRAINT "RequestEvent_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "BuyRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestEvent" ADD CONSTRAINT "RequestEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
