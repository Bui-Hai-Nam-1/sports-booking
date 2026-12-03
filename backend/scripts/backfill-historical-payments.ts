
import {
  PrismaClient,
  BookingStatus,
  PaymentProvider,
  PaymentStatus,
} from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('===== KHÔI PHỤC PAYMENT LỊCH SỬ =====');

  const result = await prisma.$transaction(async (tx) => {
    const orders = await tx.bookingOrder.findMany({
      include: {
        payments: true,
        bookings: {
          include: {
            refund: true,
          },
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
    });

    let created = 0;
    let skipped = 0;
    let totalAmount = 0;

    for (const order of orders) {
      // Không tạo trùng Payment SUCCESS.
      if (
        order.payments.some(
          (payment) => payment.status === PaymentStatus.SUCCESS,
        )
      ) {
        skipped++;
        continue;
      }

      if (order.bookings.length === 0) {
        skipped++;
        continue;
      }

      // Chỉ khôi phục khi có bằng chứng đã thanh toán:
      // - Booking CONFIRMED
      // - Booking COMPLETED
      // - Booking có Refund được tạo từ luồng đóng sân.
      const hasPaymentEvidence = order.bookings.some((booking) => {
        return (
          booking.status === BookingStatus.CONFIRMED ||
          booking.status === BookingStatus.COMPLETED ||
          booking.refund !== null
        );
      });

      if (!hasPaymentEvidence) {
        skipped++;
        continue;
      }

      await tx.payment.create({
  data: {
    bookingOrderId: order.id,
    amount: order.totalPrice,
    provider: PaymentProvider.MOCK,
    status: PaymentStatus.SUCCESS,
    transactionId: `BACKFILL-${order.id}`,
    paidAt: order.createdAt,
  },
});

      created++;
      totalAmount += Number(order.totalPrice);

      console.log(
        `Đã khôi phục: ${order.id} - ${Number(order.totalPrice)} VND`,
      );
    }

    return {
      created,
      skipped,
      totalAmount,
    };
  });

  console.log('\n===== KẾT QUẢ =====');
  console.log('Payment đã tạo:', result.created);
  console.log('Đơn được bỏ qua:', result.skipped);
  console.log('Tổng tiền Payment:', result.totalAmount, 'VND');
  console.log('Hoàn tất.');
}

main()
  .catch((error) => {
    console.error('Khôi phục thất bại:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
