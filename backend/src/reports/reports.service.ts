
import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { RevenueQueryDto } from './dto/revenue-query.dto';
import { Prisma, RefundStatus } from '@prisma/client';

export interface RevenueBucket {
  period: string;
  revenue: number;
  bookingsCount: number;
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  private formatVNDate(
    date: Date,
    groupBy: 'day' | 'month',
  ): string {
    const vnDate = new Date(date.getTime() + 7 * 60 * 60 * 1000);
    const y = vnDate.getUTCFullYear();
    const m = String(vnDate.getUTCMonth() + 1).padStart(2, '0');

    if (groupBy === 'month') {
      return `${y}-${m}`;
    }

    const d = String(vnDate.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  private generateBuckets(
    startDate: Date,
    endDate: Date,
    groupBy: 'day' | 'month',
  ): string[] {
    const periods: string[] = [];
    const current = new Date(startDate.getTime());

    while (current < endDate) {
      const period = this.formatVNDate(current, groupBy);

      if (!periods.includes(period)) {
        periods.push(period);
      }

      if (groupBy === 'month') {
        current.setUTCMonth(current.getUTCMonth() + 1);
      } else {
        current.setUTCDate(current.getUTCDate() + 1);
      }
    }

    return periods;
  }

  private getDateRange(query: RevenueQueryDto) {
    const now = new Date();

    const defaultFrom = new Date(
      now.getTime() - 29 * 24 * 60 * 60 * 1000,
    );
    defaultFrom.setUTCHours(0, 0, 0, 0);

    const from = query.from ? new Date(query.from) : defaultFrom;
    const to = query.to
      ? new Date(query.to)
      : new Date(now.getTime() + 24 * 60 * 60 * 1000);

    if (isNaN(from.getTime()) || isNaN(to.getTime())) {
      throw new BadRequestException(
        'Khoảng thời gian from/to không đúng định dạng',
      );
    }

    if (from >= to) {
      throw new BadRequestException(
        'Thời điểm bắt đầu (from) phải trước thời điểm kết thúc (to)',
      );
    }

    return { from, to };
  }

  private async buildRevenueReport(
    query: RevenueQueryDto,
    bookingFilter: Prisma.BookingWhereInput,
    options?: {
      courtIds?: string[];
    },
  ) {
    const groupBy = query.groupBy || 'day';
    const { from, to } = this.getDateRange(query);

    const bucketKeys = this.generateBuckets(from, to, groupBy);

    const bucketMap = new Map<
      string,
      { revenue: number; bookingsCount: number }
    >();

    for (const key of bucketKeys) {
      bucketMap.set(key, {
        revenue: 0,
        bookingsCount: 0,
      });
    }

    // Lấy các giao dịch thanh toán thành công trong khoảng thời gian.
    const payments = await this.prisma.payment.findMany({
      where: {
        status: 'SUCCESS',
        paidAt: {
          gte: from,
          lt: to,
        },
        bookingOrder: {
          is: {
            bookings: {
              some: bookingFilter,
            },
          },
        },
      },
      include: {
        bookingOrder: {
          include: {
            bookings: {
              select: {
                id: true,
                courtId: true,
                totalPrice: true,
                court: {
                  select: {
                    venue: {
                      select: {
                        id: true,
                        ownerId: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: {
        paidAt: 'asc',
      },
    });

    let totalRevenue = 0;
    let totalPaidBookings = 0;

    // Tránh tính trùng một đơn nếu có nhiều Payment SUCCESS.
    const processedOrderIds = new Set<string>();

    for (const payment of payments) {
      const order = payment.bookingOrder;

      if (processedOrderIds.has(order.id)) {
        continue;
      }

      processedOrderIds.add(order.id);

      const allBookings = order.bookings;

      const orderBookingTotal = allBookings.reduce(
        (sum, booking) => sum + Number(booking.totalPrice),
        0,
      );

      if (orderBookingTotal <= 0) {
        continue;
      }

      // Lọc chính xác booking thuộc phạm vi báo cáo.
      // OWNER chỉ được tính booking thuộc các sân của chính mình.
      const selectedBookings = allBookings.filter((booking) => {
        if (options?.courtIds !== undefined) {
          return options.courtIds.includes(booking.courtId);
        }

        if (query.courtId) {
          return booking.courtId === query.courtId;
        }

        if (query.venueId) {
          return booking.court.venue.id === query.venueId;
        }

        return true;
      });

      if (selectedBookings.length === 0) {
        continue;
      }

      if (!payment.paidAt) {
        continue;
      }

      const paymentAmount = Number(payment.amount);
      const period = this.formatVNDate(payment.paidAt, groupBy);
      const bucket = bucketMap.get(period);

      // Phân bổ tiền thanh toán theo tỷ trọng giá booking.
      const selectedRatio = selectedBookings.reduce(
        (sum, booking) =>
          sum + Number(booking.totalPrice) / orderBookingTotal,
        0,
      );

      const allocatedRevenue = paymentAmount * selectedRatio;

      totalRevenue += allocatedRevenue;
      totalPaidBookings += selectedBookings.length;

      if (bucket) {
        bucket.revenue += allocatedRevenue;
        bucket.bookingsCount += selectedBookings.length;
      }
    }

    // Chỉ trừ những khoản hoàn tiền đã hoàn thành.
    const completedRefunds = await this.prisma.refund.findMany({
      where: {
        status: RefundStatus.COMPLETED,
        processedAt: {
          gte: from,
          lt: to,
        },
        booking: {
          is: bookingFilter,
        },
      },
      select: {
        amount: true,
        processedAt: true,
      },
    });

    let totalRefunded = 0;

    for (const refund of completedRefunds) {
      if (!refund.processedAt) {
        continue;
      }

      const refundAmount = Number(refund.amount);
      const period = this.formatVNDate(refund.processedAt, groupBy);
      const bucket = bucketMap.get(period);

      totalRefunded += refundAmount;

      if (bucket) {
        bucket.revenue -= refundAmount;
      }
    }

    totalRevenue -= totalRefunded;

    const buckets: RevenueBucket[] = bucketKeys.map((period) => {
      const item = bucketMap.get(period)!;

      return {
        period,
        revenue: item.revenue,
        bookingsCount: item.bookingsCount,
      };
    });

    return {
      from: from.toISOString(),
      to: to.toISOString(),
      groupBy,
      totalRevenue,
      totalPaidBookings,
      totalCompletedBookings: totalPaidBookings,
      totalRefunded,
      currency: 'VND',
      buckets,
    };
  }

  async getOwnerRevenueReport(
    ownerId: string,
    query: RevenueQueryDto,
  ) {
    const venues = await this.prisma.venue.findMany({
      where: {
        ownerId,
        ...(query.venueId ? { id: query.venueId } : {}),
      },
      include: {
        courts: {
          select: {
            id: true,
          },
        },
      },
    });

    const courtIds = venues
      .flatMap((venue) => venue.courts.map((court) => court.id))
      .filter((id) => !query.courtId || id === query.courtId);

    const bookingFilter: Prisma.BookingWhereInput = {
      courtId: {
        in: courtIds,
      },
    };

    return this.buildRevenueReport(
      query,
      bookingFilter,
      { courtIds },
    );
  }

  async getAdminRevenueReport(query: RevenueQueryDto) {
    const bookingFilter: Prisma.BookingWhereInput = {
      ...(query.courtId
        ? { courtId: query.courtId }
        : {}),
      ...(query.venueId && !query.courtId
        ? { court: { venueId: query.venueId } }
        : {}),
    };

    return this.buildRevenueReport(query, bookingFilter);
  }
}
