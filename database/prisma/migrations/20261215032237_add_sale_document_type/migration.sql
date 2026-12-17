-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('CONSUMIDOR_FINAL', 'FACTURA');

-- AlterTable
ALTER TABLE "Sale" ADD COLUMN     "documentType" "DocumentType" NOT NULL DEFAULT 'CONSUMIDOR_FINAL';
