-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "bookingOrderId" TEXT;

-- CreateTable
CREATE TABLE "BookingOrder" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "totalPrice" DECIMAL(12,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BookingOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BookingOrder_userId_createdAt_idx" ON "BookingOrder"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Booking_bookingOrderId_idx" ON "Booking"("bookingOrderId");

-- AddForeignKey
ALTER TABLE "BookingOrder" ADD CONSTRAINT "BookingOrder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_bookingOrderId_fkey" FOREIGN KEY ("bookingOrderId") REFERENCES "BookingOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;
