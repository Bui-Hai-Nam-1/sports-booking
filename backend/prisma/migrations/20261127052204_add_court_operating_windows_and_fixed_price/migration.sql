-- AlterTable
ALTER TABLE "Court" ADD COLUMN     "pricePerHour" DECIMAL(12,2) NOT NULL DEFAULT 100000;

-- CreateTable
CREATE TABLE "CourtOperatingWindow" (
    "id" TEXT NOT NULL,
    "courtId" TEXT NOT NULL,
    "opensAt" TEXT NOT NULL,
    "closesAt" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourtOperatingWindow_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CourtOperatingWindow_courtId_opensAt_idx" ON "CourtOperatingWindow"("courtId", "opensAt");

-- AddForeignKey
ALTER TABLE "CourtOperatingWindow" ADD CONSTRAINT "CourtOperatingWindow_courtId_fkey" FOREIGN KEY ("courtId") REFERENCES "Court"("id") ON DELETE CASCADE ON UPDATE CASCADE;
