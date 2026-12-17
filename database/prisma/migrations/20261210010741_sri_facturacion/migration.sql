-- CreateEnum
CREATE TYPE "SriStatus" AS ENUM ('PENDING', 'SIGNED', 'SENT', 'RECEIVED', 'AUTHORIZED', 'REJECTED', 'ERROR');

-- AlterTable
ALTER TABLE "BusinessSettings" ADD COLUMN     "emissionPointCode" TEXT NOT NULL DEFAULT '001',
ADD COLUMN     "establishmentCode" TEXT NOT NULL DEFAULT '001',
ADD COLUMN     "sriAccountingRequired" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "sriCertificateExpiresAt" TIMESTAMP(3),
ADD COLUMN     "sriCertificateSubject" TEXT,
ADD COLUMN     "sriCertificateUpdatedAt" TIMESTAMP(3),
ADD COLUMN     "sriContributorSpecial" TEXT;

-- CreateTable
CREATE TABLE "SriInvoice" (
    "id" UUID NOT NULL,
    "saleId" UUID NOT NULL,
    "accessKey" TEXT NOT NULL,
    "status" "SriStatus" NOT NULL DEFAULT 'PENDING',
    "environment" TEXT NOT NULL DEFAULT 'TEST',
    "establishment" TEXT NOT NULL,
    "emissionPoint" TEXT NOT NULL,
    "sequential" TEXT NOT NULL,
    "xmlUnsigned" TEXT,
    "xmlSigned" TEXT,
    "authorizedXml" TEXT,
    "authorizationNumber" TEXT,
    "authorizedAt" TIMESTAMP(3),
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastAttemptAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SriInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SriInvoice_saleId_key" ON "SriInvoice"("saleId");

-- CreateIndex
CREATE UNIQUE INDEX "SriInvoice_accessKey_key" ON "SriInvoice"("accessKey");

-- CreateIndex
CREATE INDEX "SriInvoice_status_idx" ON "SriInvoice"("status");

-- CreateIndex
CREATE INDEX "SriInvoice_createdAt_idx" ON "SriInvoice"("createdAt");

-- AddForeignKey
ALTER TABLE "SriInvoice" ADD CONSTRAINT "SriInvoice_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE CASCADE ON UPDATE CASCADE;
