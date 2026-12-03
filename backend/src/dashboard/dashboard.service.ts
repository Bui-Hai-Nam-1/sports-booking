import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { DashboardQueryDto } from './dto/dashboard-query.dto';
import {
  BookingStatus,
  ComplaintStatus,
  PaymentStatus,
  RefundStatus,
} from '@prisma/client';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getOwnerDashboard(ownerId: string, query: DashboardQueryDto) {
    const venues = await this.prisma.venue.findMany({
      where: {
        ownerId,
        ...(query.venueId ? { id: query.venueId } : {}),
      },
      include: {
        courts: {
          select: { id: true, name: true, sportType: true },
        },
      },
    });

    const courtIds = venues.flatMap((v) => v.courts.map((c) => c.id));

    // Khoảng thời gian cho các chỉ số Booking, lọc theo ngày sử dụng sân.
    const dateFilter: any = {};
    if (query.from) dateFilter.gte = new Date(query.from);
    if (query.to) dateFilter.lte = new Date(query.to);

    const bookingWhere: any = {
      courtId: { in: courtIds },
      ...(Object.keys(dateFilter).length > 0
        ? { startAt: dateFilter }
        : {}),
    };

    // Khoảng thời gian doanh thu, lọc theo thời điểm thanh toán/hoàn tiền.
    const cashflowDateFilter: any = {};
    if (query.from) {
      cashflowDateFilter.gte = new Date(query.from);
    }
    if (query.to) {
      cashflowDateFilter.lte = new Date(query.to);
    }

    const cashflowDateCondition =
      Object.keys(cashflowDateFilter).length > 0
        ? cashflowDateFilter
        : undefined;

    const [
      totalBookings,
      pendingBookings,
      completedBookings,
      cancelledBookings,
      rejectedBookings,
      allCompletedBookings,
      successfulPayments,
      completedRefunds,
      reviewsAggregate,
      recentBookings,
    ] = await Promise.all([
      this.prisma.booking.count({
        where: bookingWhere,
      }),

      this.prisma.booking.count({
        where: {
          ...bookingWhere,
          status: BookingStatus.PENDING,
        },
      }),

      this.prisma.booking.count({
        where: {
          ...bookingWhere,
          status: BookingStatus.COMPLETED,
        },
      }),

      this.prisma.booking.count({
        where: {
          ...bookingWhere,
          status: BookingStatus.CANCELLED,
        },
      }),

      this.prisma.booking.count({
        where: {
          ...bookingWhere,
          status: BookingStatus.REJECTED,
        },
      }),

      // Vẫn giữ số booking COMPLETED để hiển thị thống kê trạng thái.
      this.prisma.booking.findMany({
        where: {
          ...bookingWhere,
          status: BookingStatus.COMPLETED,
        },
        select: {
          courtId: true,
          totalPrice: true,
        },
      }),

      // Thanh toán thành công của các đơn có booking thuộc sân chủ sở hữu.
      this.prisma.payment.findMany({
        where: {
          status: PaymentStatus.SUCCESS,
          paidAt: cashflowDateCondition
            ? cashflowDateCondition
            : { not: null },
          bookingOrder: {
            bookings: {
              some: {
                courtId: { in: courtIds },
              },
            },
          },
        },
        include: {
          bookingOrder: {
            select: {
              bookings: {
                select: {
                  courtId: true,
                  totalPrice: true,
                },
              },
            },
          },
        },
      }),

      // Chỉ trừ các khoản hoàn tiền đã hoàn tất.
      this.prisma.refund.findMany({
        where: {
          status: RefundStatus.COMPLETED,
          processedAt: cashflowDateCondition
            ? cashflowDateCondition
            : { not: null },
          booking: {
            courtId: { in: courtIds },
          },
        },
        include: {
          booking: {
            select: {
              courtId: true,
            },
          },
        },
      }),

      this.prisma.review.aggregate({
        where: {
          courtId: { in: courtIds },
        },
        _avg: {
          rating: true,
        },
        _count: {
          id: true,
        },
      }),

      this.prisma.booking.findMany({
        where: {
          courtId: { in: courtIds },
        },
        take: 5,
        orderBy: {
          createdAt: 'desc',
        },
        include: {
          user: {
            select: { fullName: true },
          },
          court: {
            select: { name: true },
          },
        },
      }),
    ]);

    // Khởi tạo doanh thu cho từng sân.
    const revenueByCourt = new Map<string, number>();

    for (const courtId of courtIds) {
      revenueByCourt.set(courtId, 0);
    }

    // Phân bổ Payment theo tỷ trọng giá trị booking trong cùng đơn.
    for (const payment of successfulPayments) {
      const bookings = payment.bookingOrder.bookings;

      const orderTotal = bookings.reduce(
        (sum, booking) => sum + Number(booking.totalPrice),
        0,
      );

      if (orderTotal <= 0) continue;

      const paymentAmount = Number(payment.amount);

      for (const booking of bookings) {
        if (!revenueByCourt.has(booking.courtId)) continue;

        const bookingShare =
          Number(booking.totalPrice) / orderTotal;

        const allocatedAmount = paymentAmount * bookingShare;

        revenueByCourt.set(
          booking.courtId,
          (revenueByCourt.get(booking.courtId) || 0) +
            allocatedAmount,
        );
      }
    }

    // Trừ Refund đã hoàn tất vào đúng sân của booking được hoàn tiền.
    for (const refund of completedRefunds) {
      const courtId = refund.booking.courtId;

      if (!revenueByCourt.has(courtId)) continue;

      revenueByCourt.set(
        courtId,
        (revenueByCourt.get(courtId) || 0) -
          Number(refund.amount),
      );
    }

    // Tổng doanh thu thực thu của chủ sân.
    const totalRevenue = Array.from(revenueByCourt.values()).reduce(
      (sum, revenue) => sum + revenue,
      0,
    );

    // Thống kê từng sân.
    const courtStats = venues.flatMap((venue) =>
      venue.courts.map((court) => {
        const courtCompleted = allCompletedBookings.filter(
          (booking) => booking.courtId === court.id,
        );

        return {
          courtId: court.id,
          courtName: court.name,
          venueName: venue.name,
          sportType: court.sportType,

          // Đây vẫn là số booking COMPLETED, không phải số đã thanh toán.
          completedBookingsCount: courtCompleted.length,

          // Doanh thu tính theo Payment SUCCESS trừ Refund COMPLETED.
          revenue: revenueByCourt.get(court.id) || 0,
        };
      }),
    );

    return {
      totalBookings,
      pendingBookings,
      completedBookings,
      cancelledBookings,
      rejectedBookings,
      totalRevenue,

      averageRating:
        reviewsAggregate._avg.rating !== null
          ? Number(reviewsAggregate._avg.rating.toFixed(1))
          : 0,

      totalReviews: reviewsAggregate._count.id,
      courtStats,
      recentBookings,
    };
  }

  async getAdminDashboard() {
    const [
      totalUsers,
      totalVenues,
      totalCourts,
      totalBookings,
      completedBookings,
      openComplaints,
      successfulPayments,
      completedRefunds,
      recentBookings,
      recentComplaints,
    ] = await Promise.all([
      this.prisma.user.count(),

      this.prisma.venue.count(),

      this.prisma.court.count(),

      this.prisma.booking.count(),

      this.prisma.booking.count({
        where: {
          status: BookingStatus.COMPLETED,
        },
      }),

      this.prisma.complaint.count({
        where: {
          status: {
            in: [
              ComplaintStatus.OPEN,
              ComplaintStatus.IN_PROGRESS,
            ],
          },
        },
      }),

      this.prisma.payment.findMany({
        where: {
          status: PaymentStatus.SUCCESS,
          paidAt: { not: null },
        },
        select: {
          amount: true,
        },
      }),

      this.prisma.refund.findMany({
        where: {
          status: RefundStatus.COMPLETED,
          processedAt: { not: null },
        },
        select: {
          amount: true,
        },
      }),

      this.prisma.booking.findMany({
        take: 5,
        orderBy: {
          createdAt: 'desc',
        },
        include: {
          user: {
            select: {
              fullName: true,
              email: true,
            },
          },
          court: {
            select: {
              name: true,
            },
          },
        },
      }),

      this.prisma.complaint.findMany({
        take: 5,
        orderBy: {
          createdAt: 'desc',
        },
        include: {
          complainant: {
            select: {
              fullName: true,
            },
          },
        },
      }),
    ]);

    const totalPaid = successfulPayments.reduce(
      (sum, payment) => sum + Number(payment.amount),
      0,
    );

    const totalRefunded = completedRefunds.reduce(
      (sum, refund) => sum + Number(refund.amount),
      0,
    );

    const totalRevenue = totalPaid - totalRefunded;

    return {
      totalUsers,
      totalVenues,
      totalCourts,
      totalBookings,
      completedBookings,
      openComplaints,
      totalRevenue,
      recentBookings,
      recentComplaints,
    };
  }
}