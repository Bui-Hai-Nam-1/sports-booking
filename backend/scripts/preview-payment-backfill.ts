
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('===== KIỂM TRA PAYMENT LỊCH SỬ =====');
  console.log('Chế độ: CHỈ ĐỌC - KHÔNG GHI DATABASE\n');

  const orders = await prisma.bookingOrder.findMany({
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

  const candidates: Array<{
    orderId: string;
    createdAt: string;
    amount: number;
    bookingCount: number;
    evidence: string[];
    refundTotal: number;
    existingPayments: number;
  }> = [];

  let skippedPaid = 0;
  let skippedNoEvidence = 0;
  let skippedNoBookings = 0;

  for (const order of orders) {
    if (order.payments.some((p) => p.status === 'SUCCESS')) {
      skippedPaid++;
      continue;
    }

    if (order.bookings.length === 0) {
      skippedNoBookings++;
      continue;
    }

    const evidence: string[] = [];

    for (const booking of order.bookings) {
      if (booking.status === 'CONFIRMED') {
        evidence.push(`Booking ${booking.id}: CONFIRMED`);
      }

      if (booking.status === 'COMPLETED') {
        evidence.push(`Booking ${booking.id}: COMPLETED`);
      }

      if (booking.refund) {
        evidence.push(
          `Booking ${booking.id}: có Refund ${booking.refund.status}`,
        );
      }
    }

    if (evidence.length === 0) {
      skippedNoEvidence++;
      continue;
    }

    const refundTotal = order.bookings.reduce((sum, booking) => {
      if (booking.refund?.status === 'COMPLETED') {
        return sum + Number(booking.refund.amount);
      }

      return sum;
    }, 0);

    candidates.push({
      orderId: order.id,
      createdAt: order.createdAt.toISOString(),
      amount: Number(order.totalPrice),
      bookingCount: order.bookings.length,
      evidence,
      refundTotal,
      existingPayments: order.payments.length,
    });
  }

  console.log('===== CÁC ĐƠN CÓ BẰNG CHỨNG ĐÃ THANH TOÁN =====\n');

  for (const item of candidates) {
    console.log({
      orderId: item.orderId,
      createdAt: item.createdAt,
      amount: item.amount,
      bookingCount: item.bookingCount,
      evidence: item.evidence,
      completedRefund: item.refundTotal,
      existingPayments: item.existingPayments,
    });
  }

  const totalAmount = candidates.reduce(
    (sum, item) => sum + item.amount,
    0,
  );

  const totalRefund = candidates.reduce(
    (sum, item) => sum + item.refundTotal,
    0,
  );

  console.log('\n===== TỔNG KẾT =====');
  console.log('Tổng BookingOrder:', orders.length);
  console.log('Đơn đã có Payment SUCCESS:', skippedPaid);
  console.log('Đơn không có booking:', skippedNoBookings);
  console.log('Đơn không đủ bằng chứng:', skippedNoEvidence);
  console.log('Đơn đề xuất khôi phục:', candidates.length);
  console.log('Tổng tiền thanh toán đề xuất:', totalAmount, 'VND');
  console.log('Tổng Refund COMPLETED liên quan:', totalRefund, 'VND');
  console.log(
    'Tạm tính sau hoàn tiền:',
    totalAmount - totalRefund,
    'VND',
  );

  console.log('\nLƯU Ý: Đây chỉ là kết quả xem trước.');
  console.log('Chưa có Payment nào được tạo hoặc cập nhật.');
}

main()
  .catch((error) => {
    console.error('Lỗi kiểm tra:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
