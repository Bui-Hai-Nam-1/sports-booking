-- AlterTable
ALTER TABLE "Court" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "Review" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- CreateIndex
CREATE INDEX "Court_venueId_isActive_sportType_idx" ON "Court"("venueId", "isActive", "sportType");

-- CreateIndex
CREATE INDEX "Venue_status_isActive_idx" ON "Venue"("status", "isActive");
