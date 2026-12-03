
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import {
  BookingStatus,
  PaymentProvider,
  PaymentStatus,
  Prisma,
  VenueStatus,
} from '@prisma/client';
import type { AuthenticatedUser } from '../common/auth/auth.types';
import type { PaginatedResponse } from '../common/types/api.types';
import { PrismaService } from '../prisma/prisma.service';
import { isValidDateString } from './booking.types';
import {
  addDaysToDateString,
  assertCancellationAllowed,
  assertValidStatusTransition,
  buildDateTimeFromLocal,
  calculateFixedBookingTotalPrice,
  isWithinCourtOperatingWindow,
  resolveBookingSegmentsFromInput,
} from './booking-rules';
import type {
  CheckAvailabilityDto,
  CreateBookingDto,
} from './dto/create-booking.dto';
import type {
  CancelBookingDto,
  ListBookingsQueryDto,
  UpdateBookingStatusDto,
} from './dto/manage-booking.dto';
import { Cron } from '@nestjs/schedule';

const bookingDetailInclude = {
  court: {
    select: {
      id: true,
      name: true,
      sportType: true,
      isActive: true,
      venue: {
        select: {
          id: true,
          name: true,
          address: true,
          ownerId: true,
          status: true,
          isActive: true,
        },
      },
    },
  },
  refund: {
    select: {
      id: true,
      amount: true,
      reason: true,
      status: true,
      transactionReference: true,
      processedAt: true,
      createdAt: true,
    },
  },
  user: {
    select: {
      id: true,
      fullName: true,
      email: true,
    },
  },
} satisfies Prisma.BookingInclude;

@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService) {}
    @Cron('*/30 * * * * *')
  async expirePendingBookings() {
    const now = new Date();

    await this.prisma.booking.updateMany({
      where: {
        status: BookingStatus.PENDING,
        expiresAt: {
          lte: now,
        },
      },
      data: {
        status: BookingStatus.CANCELLED,
        cancelReason: 'Hết thời gian giữ sân 15 phút',
        cancelledAt: now,
      },
    });
  }

    async checkSlotAvailability(dto: CheckAvailabilityDto) {
    // ==========================================
    // 1. KIỂM TRA ĐẶT NHIỀU SÂN
    // ==========================================
    if (dto.courts?.length) {
      const courtIds = dto.courts.map((item) => item.courtId);

      if (new Set(courtIds).size !== courtIds.length) {
        throw new BadRequestException(
          'A court can only appear once in a booking order',
        );
      }

      const results = await Promise.all(
        dto.courts.map(async (selection) => {
          const { startAt, endAt, segments } =
            resolveBookingSegmentsFromInput(selection);

          if (startAt.getTime() <= Date.now()) {
            return {
              available: false,
              reason: 'Selected time slot is already in the past',
              courtId: selection.courtId,
              startAt: startAt.toISOString(),
              endAt: endAt.toISOString(),
              totalPrice: 0,
              breakdown: [],
              hasPendingOverlap: false,
              pendingWarning: null,
            };
          }

          const court = await this.prisma.court.findFirst({
            where: {
              id: selection.courtId,
              isActive: true,
              venue: {
                status: VenueStatus.APPROVED,
                isActive: true,
              },
            },
            include: {
              operatingWindows: true,
            },
          });

          if (!court) {
            throw new NotFoundException(
              `Court ${selection.courtId} not found or unavailable`,
            );
          }

          if (
            !isWithinCourtOperatingWindow({
              startAt,
              endAt,
              operatingWindows: court.operatingWindows,
            })
          ) {
            return {
              available: false,
              reason: 'Selected time is outside the court operating hours',
              courtId: court.id,
              startAt: startAt.toISOString(),
              endAt: endAt.toISOString(),
              totalPrice: 0,
              breakdown: [],
              hasPendingOverlap: false,
              pendingWarning: null,
            };
          }

          let pricing: ReturnType<
            typeof calculateFixedBookingTotalPrice
          >;

          try {
            pricing = calculateFixedBookingTotalPrice({
              segments,
              pricePerHour: court.pricePerHour,
            });
          } catch (error) {
            return {
              available: false,
              reason:
                error instanceof Error
                  ? error.message
                  : 'Unable to calculate booking price',
              courtId: court.id,
              startAt: startAt.toISOString(),
              endAt: endAt.toISOString(),
              totalPrice: 0,
              breakdown: [],
              hasPendingOverlap: false,
              pendingWarning: null,
            };
          }

          const now = new Date();

          const [
            maintenanceBlock,
            overlappingBooking,
            pendingOverlap,
          ] = await Promise.all([
            // Kiểm tra sân có đang bảo trì không
            this.prisma.maintenanceBlock.findFirst({
              where: {
                courtId: court.id,
                startAt: { lt: endAt },
                endAt: { gt: startAt },
              },
            }),

            // Kiểm tra booking đã xác nhận hoặc đang được giữ giờ
            this.prisma.booking.findFirst({
              where: {
                courtId: court.id,
                OR: [
                  {
                    status: BookingStatus.CONFIRMED,
                  },
                  {
                    status: BookingStatus.PENDING,
                    OR: [
                      { expiresAt: { gt: now } },
                      { expiresAt: null },
                    ],
                  },
                ],
                startAt: { lt: endAt },
                endAt: { gt: startAt },
              },
              select: {
                id: true,
              },
            }),

            // Kiểm tra riêng booking đang chờ thanh toán
            this.prisma.booking.findFirst({
              where: {
                courtId: court.id,
                status: BookingStatus.PENDING,
                OR: [
                  { expiresAt: { gt: now } },
                  { expiresAt: null },
                ],
                startAt: { lt: endAt },
                endAt: { gt: startAt },
              },
              select: {
                id: true,
              },
            }),
          ]);

          const reason = maintenanceBlock
            ? `Maintenance scheduled: ${maintenanceBlock.reason}`
            : overlappingBooking
              ? 'Selected time slot is already booked'
              : null;

          return {
            available: reason === null,
            reason,
            courtId: court.id,
            startAt: startAt.toISOString(),
            endAt: endAt.toISOString(),
            totalPrice: pricing.totalPrice,
            breakdown: pricing.breakdown,
            hasPendingOverlap: Boolean(pendingOverlap),
            pendingWarning: pendingOverlap
              ? 'Khung giờ này đang được giữ tạm thời, chờ thanh toán'
              : null,
          };
        }),
      );

      return {
        available: results.every((item) => item.available),
        reason:
          results.find((item) => !item.available)?.reason ?? null,
        hasPendingOverlap: results.some(
          (item) => item.hasPendingOverlap,
        ),
        pendingWarning: results.some(
          (item) => item.hasPendingOverlap,
        )
          ? 'Một hoặc nhiều sân đang được giữ tạm thời, chờ thanh toán'
          : null,
        totalPrice: results.reduce(
          (sum, item) => sum + item.totalPrice,
          0,
        ),
        courts: results,
      };
    }

    // ==========================================
    // 2. KIỂM TRA ĐẶT MỘT SÂN (API CŨ)
    // ==========================================
    if (!dto.courtId) {
      throw new BadRequestException('courtId or courts is required');
    }

    const { startAt, endAt, segments } =
      resolveBookingSegmentsFromInput(dto);

    if (startAt.getTime() <= Date.now()) {
      return {
        available: false,
        reason: 'Selected time slot is already in the past',
        courtId: dto.courtId,
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        totalPrice: 0,
        breakdown: [],
        hasPendingOverlap: false,
        pendingWarning: null,
      };
    }

    const court = await this.prisma.court.findFirst({
      where: {
        id: dto.courtId,
        isActive: true,
        venue: {
          status: VenueStatus.APPROVED,
          isActive: true,
        },
      },
      include: {
        operatingWindows: true,
      },
    });

    if (!court) {
      throw new NotFoundException('Court not found or unavailable');
    }

    if (
      !isWithinCourtOperatingWindow({
        startAt,
        endAt,
        operatingWindows: court.operatingWindows,
      })
    ) {
      return {
        available: false,
        reason: 'Selected time is outside the court operating hours',
        courtId: court.id,
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        totalPrice: 0,
        breakdown: [],
        hasPendingOverlap: false,
        pendingWarning: null,
      };
    }

    let pricing: ReturnType<
      typeof calculateFixedBookingTotalPrice
    >;

    try {
      pricing = calculateFixedBookingTotalPrice({
        segments,
        pricePerHour: court.pricePerHour,
      });
    } catch (error) {
      return {
        available: false,
        reason:
          error instanceof Error
            ? error.message
            : 'Unable to calculate booking price',
        courtId: dto.courtId,
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        totalPrice: 0,
        breakdown: [],
        hasPendingOverlap: false,
        pendingWarning: null,
      };
    }

    const now = new Date();

    const [
      maintenanceBlock,
      overlappingBooking,
      pendingOverlap,
    ] = await Promise.all([
      // Kiểm tra sân có đang bảo trì không
      this.prisma.maintenanceBlock.findFirst({
        where: {
          courtId: court.id,
          startAt: { lt: endAt },
          endAt: { gt: startAt },
        },
      }),

      // Booking đã xác nhận hoặc đang được giữ giờ
      this.prisma.booking.findFirst({
        where: {
          courtId: court.id,
          OR: [
            {
              status: BookingStatus.CONFIRMED,
            },
            {
              status: BookingStatus.PENDING,
              OR: [
                { expiresAt: { gt: now } },
                { expiresAt: null },
              ],
            },
          ],
          startAt: { lt: endAt },
          endAt: { gt: startAt },
        },
        select: {
          id: true,
          status: true,
        },
      }),

      // Booking đang chờ thanh toán
      this.prisma.booking.findFirst({
        where: {
          courtId: court.id,
          status: BookingStatus.PENDING,
          OR: [
            { expiresAt: { gt: now } },
            { expiresAt: null },
          ],
          startAt: { lt: endAt },
          endAt: { gt: startAt },
        },
        select: {
          id: true,
        },
      }),
    ]);

    if (maintenanceBlock) {
      return {
        available: false,
        reason: `Maintenance scheduled: ${maintenanceBlock.reason}`,
        courtId: court.id,
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        totalPrice: pricing.totalPrice,
        breakdown: pricing.breakdown,
        hasPendingOverlap: Boolean(pendingOverlap),
        pendingWarning: pendingOverlap
          ? 'Khung giờ này đang được giữ tạm thời, chờ thanh toán'
          : null,
      };
    }

    if (overlappingBooking) {
      return {
        available: false,
        reason: 'Selected time slot is already booked',
        courtId: court.id,
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        totalPrice: pricing.totalPrice,
        breakdown: pricing.breakdown,
        hasPendingOverlap: Boolean(pendingOverlap),
        pendingWarning: pendingOverlap
          ? 'Khung giờ này đang được giữ tạm thời, chờ thanh toán'
          : null,
      };
    }

    return {
      available: true,
      reason: null,
      courtId: court.id,
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
      totalPrice: pricing.totalPrice,
      breakdown: pricing.breakdown,
      hasPendingOverlap: Boolean(pendingOverlap),
      pendingWarning: pendingOverlap
        ? 'Khung giờ này đang được giữ tạm thời, chờ thanh toán'
        : null,
    };
  }

  async createBooking(
    user: AuthenticatedUser,
    dto: CreateBookingDto,
  ) {
    const isMultiCourt = Boolean(dto.courts?.length);

    if (!isMultiCourt && !dto.courtId) {
      throw new BadRequestException(
        'courtId or courts is required',
      );
    }

    const selections = isMultiCourt
      ? dto.courts!
      : [
          {
            courtId: dto.courtId!,
            slots: dto.slots,
            startAt: dto.startAt,
            endAt: dto.endAt,
          },
        ];

    const courtIds = selections.map((item) => item.courtId);

    if (new Set(courtIds).size !== courtIds.length) {
      throw new BadRequestException(
        'A court can only appear once in a booking order',
      );
    }

    const resolvedSelections = selections.map((selection) => {
      const resolved =
        resolveBookingSegmentsFromInput(selection);

      if (resolved.startAt.getTime() <= Date.now()) {
        throw new BadRequestException(
          'Cannot create a booking in the past',
        );
      }

      return {
        courtId: selection.courtId,
        ...resolved,
      };
    });

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          // Khóa theo thứ tự cố định để giảm nguy cơ deadlock.
          for (const courtId of [...courtIds].sort()) {
            await tx.$executeRaw`
              SELECT pg_advisory_xact_lock(hashtext(${courtId}))
            `;
          }

          const createdItems: Array<{
            courtId: string;
            startAt: Date;
            endAt: Date;
            totalPrice: number;
          }> = [];

          // Kiểm tra toàn bộ sân trước khi tạo booking.
          for (const selection of resolvedSelections) {
            const court = await tx.court.findFirst({
              where: {
                id: selection.courtId,
                isActive: true,
                venue: {
                  status: VenueStatus.APPROVED,
                  isActive: true,
                },
              },
              include: {
                operatingWindows: true,
              },
            });

            if (!court) {
              throw new NotFoundException(
                `Court ${selection.courtId} not found or unavailable`,
              );
            }

            if (
              !isWithinCourtOperatingWindow({
                startAt: selection.startAt,
                endAt: selection.endAt,
                operatingWindows: court.operatingWindows,
              })
            ) {
              throw new BadRequestException(
                `Selected time on court ${court.name} is outside its operating hours`,
              );
            }

            const { totalPrice } =
              calculateFixedBookingTotalPrice({
                segments: selection.segments,
                pricePerHour: court.pricePerHour,
              });

            const [maintenanceConflict, bookingConflict] =
              await Promise.all([
                tx.maintenanceBlock.findFirst({
                  where: {
                    courtId: court.id,
                    startAt: { lt: selection.endAt },
                    endAt: { gt: selection.startAt },
                  },
                }),

                tx.booking.findFirst({
  where: {
    courtId: court.id,
    OR: [
      {
        status: BookingStatus.CONFIRMED,
      },
      {
        status: BookingStatus.PENDING,
        OR: [
          { expiresAt: { gt: new Date() } },
          { expiresAt: null },
        ],
      },
    ],
    startAt: { lt: selection.endAt },
    endAt: { gt: selection.startAt },
  },
  select: {
    id: true,
  },
}),
              ]);

            if (maintenanceConflict) {
              throw new ConflictException(
                `Court ${court.name} is locked for maintenance (${maintenanceConflict.reason})`,
              );
            }

            if (bookingConflict) {
              throw new ConflictException(
                `Selected time slot on court ${court.name} overlaps an existing booking`,
              );
            }

            createdItems.push({
              courtId: court.id,
              startAt: selection.startAt,
              endAt: selection.endAt,
              totalPrice,
            });
          }

          // Cộng tổng tiền bằng Decimal để tránh sai số số thực.
          const orderTotal = createdItems.reduce(
            (sum, item) =>
              sum.add(new Prisma.Decimal(item.totalPrice)),
            new Prisma.Decimal(0),
          );

          // Tạo đơn cha.
          const order = await tx.bookingOrder.create({
  data: {
    userId: user.id,
    totalPrice: orderTotal,
  },
});

// Giữ sân trong 15 phút
const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

          // Tạo từng booking con.
          const bookings: Array<
            Prisma.BookingGetPayload<{
              include: typeof bookingDetailInclude;
            }>
          > = [];

          for (const item of createdItems) {
            const booking = await tx.booking.create({
              data: {
                userId: user.id,
                courtId: item.courtId,
                bookingOrderId: order.id,
                startAt: item.startAt,
                endAt: item.endAt,
                totalPrice: new Prisma.Decimal(item.totalPrice),

                // Chờ khách thanh toán
                status: BookingStatus.PENDING,
                expiresAt: expiresAt,

                notes: dto.notes?.trim() || null,
              },
              include: bookingDetailInclude,
            });

            bookings.push(booking);
          }

          if (!isMultiCourt) {
            return bookings[0];
          }

          return {
            id: order.id,
            totalPrice: order.totalPrice,
            createdAt: order.createdAt,
            updatedAt: order.updatedAt,
            bookings,
          };
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          maxWait: 5000,
          timeout: 20000,
        },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === 'P2034' || error.code === 'P2002')
      ) {
        throw new ConflictException(
          'Booking request conflicted with another transaction. Please refresh and try again.',
        );
      }

      throw error;
    }
  }
async mockPayment(
  user: AuthenticatedUser,
  bookingId: string,
  dto: { success: boolean },
) {
  if (typeof dto.success !== 'boolean') {
    throw new BadRequestException('success phải là true hoặc false');
  }

  const result = await this.prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: {
        bookingOrder: {
          include: {
            bookings: true,
          },
        },
      },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    if (booking.userId !== user.id) {
      throw new ForbiddenException(
        'Bạn không có quyền thanh toán booking này',
      );
    }

    if (!booking.bookingOrder) {
      throw new ConflictException('Không tìm thấy đơn đặt sân');
    }

    const order = booking.bookingOrder;

    // Không ghi nhận thanh toán thành công hai lần
    const existingPayment = await tx.payment.findFirst({
      where: {
        bookingOrderId: order.id,
        status: PaymentStatus.SUCCESS,
      },
    });

    if (existingPayment) {
      return {
        success: true,
        status: BookingStatus.CONFIRMED,
        message: 'Đơn đặt sân đã được thanh toán thành công',
      };
    }

    const now = new Date();
    const orderBookings = order.bookings;

    if (
      orderBookings.some(
        (item) => item.status !== BookingStatus.PENDING,
      )
    ) {
      throw new ConflictException(
        'Đơn đặt sân không còn ở trạng thái chờ thanh toán',
      );
    }

    if (
      orderBookings.some(
        (item) => !item.expiresAt || item.expiresAt <= now,
      )
    ) {
      await tx.booking.updateMany({
        where: {
          bookingOrderId: order.id,
          status: BookingStatus.PENDING,
        },
        data: {
          status: BookingStatus.CANCELLED,
          cancelReason: 'Hết thời gian giữ sân 15 phút',
          cancelledAt: now,
        },
      });

      return { expired: true };
    }

    // Thanh toán thất bại: giữ nguyên PENDING
    if (!dto.success) {
      await tx.payment.create({
        data: {
          bookingOrderId: order.id,
          amount: order.totalPrice,
          provider: PaymentProvider.MOCK,
          status: PaymentStatus.FAILED,
        },
      });

      return {
        success: false,
        status: BookingStatus.PENDING,
        message: 'Thanh toán thất bại. Bạn có thể thử lại.',
      };
    }

    // Thanh toán thành công: xác nhận toàn bộ Booking con
    const updated = await tx.booking.updateMany({
      where: {
        bookingOrderId: order.id,
        status: BookingStatus.PENDING,
        expiresAt: { gt: now },
      },
      data: {
        status: BookingStatus.CONFIRMED,
      },
    });

    if (updated.count !== orderBookings.length) {
      throw new ConflictException(
        'Đơn đã hết hạn hoặc trạng thái đã thay đổi',
      );
    }

    // Chỉ tạo một Payment SUCCESS cho cả đơn
    await tx.payment.create({
      data: {
        bookingOrderId: order.id,
        amount: order.totalPrice,
        provider: PaymentProvider.MOCK,
        status: PaymentStatus.SUCCESS,
        transactionId: `MOCK-${order.id}`,
        paidAt: now,
      },
    });

    return {
      success: true,
      status: PaymentStatus.SUCCESS,
      message: 'Thanh toán mô phỏng thành công',
    };
  });

  if ('expired' in result && result.expired) {
    throw new ConflictException(
      'Đã hết thời gian giữ sân. Vui lòng đặt lại.',
    );
  }

  return result;
}


  async listMyBookings(
    user: AuthenticatedUser,
    query: ListBookingsQueryDto,
  ): Promise<
    PaginatedResponse<
      Prisma.BookingGetPayload<{
        include: typeof bookingDetailInclude;
      }>
    >
  > {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    const where: Prisma.BookingWhereInput = {
      userId: user.id,
      ...(query.status ? { status: query.status } : {}),
      ...(query.courtId ? { courtId: query.courtId } : {}),
      ...this.buildDateRangeFilter(
        query.dateFrom,
        query.dateTo,
        query.date,
      ),
    };

    const [items, total] = await Promise.all([
      this.prisma.booking.findMany({
        where,
        include: bookingDetailInclude,
        orderBy: { startAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),

      this.prisma.booking.count({ where }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async listManagedBookings(
    user: AuthenticatedUser,
    query: ListBookingsQueryDto,
  ): Promise<
    PaginatedResponse<
      Prisma.BookingGetPayload<{
        include: typeof bookingDetailInclude;
      }>
    >
  > {
    if (user.role !== 'OWNER' && user.role !== 'ADMIN') {
      throw new ForbiddenException(
        'Only court owners or admins can list venue bookings',
      );
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    const where: Prisma.BookingWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.courtId ? { courtId: query.courtId } : {}),
      ...this.buildDateRangeFilter(
        query.dateFrom,
        query.dateTo,
        query.date,
      ),
      court: {
        ...(query.venueId ? { venueId: query.venueId } : {}),
        ...(user.role === 'OWNER'
          ? { venue: { ownerId: user.id } }
          : {}),
      },
    };

    const [items, total] = await Promise.all([
      this.prisma.booking.findMany({
        where,
        include: bookingDetailInclude,
        orderBy: [
          { startAt: 'asc' },
          { createdAt: 'desc' },
        ],
        skip: (page - 1) * limit,
        take: limit,
      }),

      this.prisma.booking.count({ where }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getBookingById(
  user: AuthenticatedUser,
  bookingId: string,
) {
  const booking = await this.prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      ...bookingDetailInclude,
      bookingOrder: {
        include: {
          bookings: {
            include: bookingDetailInclude,
            orderBy: {
              createdAt: 'asc',
            },
          },
        },
      },
    },
  });

  if (!booking) {
    throw new NotFoundException('Booking not found');
  }

  const isCustomer = booking.userId === user.id;
  const isVenueOwner = booking.court.venue.ownerId === user.id;
  const isAdmin = user.role === 'ADMIN';

  if (!isCustomer && !isVenueOwner && !isAdmin) {
    throw new ForbiddenException(
      'You do not have access to this booking',
    );
  }

  return booking;
}

  async cancelBooking(
    user: AuthenticatedUser,
    bookingId: string,
    dto: CancelBookingDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        include: bookingDetailInclude,
      });

      if (!booking) {
        throw new NotFoundException('Booking not found');
      }

      const isBookingOwner = booking.userId === user.id;
      const isVenueOwner = booking.court.venue.ownerId === user.id;
      const isAdmin = user.role === 'ADMIN';

      if (!isBookingOwner && !isVenueOwner && !isAdmin) {
        throw new ForbiddenException(
          'You cannot cancel another user booking',
        );
      }

      const now = new Date();

      assertCancellationAllowed({
        status: booking.status,
        startAt: booking.startAt,
        actorRole: isAdmin
          ? 'ADMIN'
          : isVenueOwner && !isBookingOwner
            ? 'OWNER'
            : 'CUSTOMER',
        now,
      });

      const updated = await tx.booking.updateMany({
        where: {
          id: booking.id,
          status: booking.status,
        },
        data: {
          status: BookingStatus.CANCELLED,
          cancelReason: dto.reason.trim(),
          cancelledAt: now,
          cancelledById: user.id,
        },
      });

      if (updated.count === 0) {
        throw new ConflictException(
          'Booking status changed concurrently; please retry',
        );
      }

      return tx.booking.findUniqueOrThrow({
        where: { id: booking.id },
        include: bookingDetailInclude,
      });
    });
  }

  async updateBookingStatus(
    user: AuthenticatedUser,
    bookingId: string,
    dto: UpdateBookingStatusDto,
  ) {
    if (user.role !== 'OWNER' && user.role !== 'ADMIN') {
      throw new ForbiddenException(
        'Only court owners or admins can change booking status',
      );
    }

    return this.prisma.$transaction(
      async (tx) => {
        let booking = await tx.booking.findUnique({
          where: { id: bookingId },
          include: bookingDetailInclude,
        });

        if (!booking) {
          throw new NotFoundException('Booking not found');
        }

        if (
          user.role === 'OWNER' &&
          booking.court.venue.ownerId !== user.id
        ) {
          throw new ForbiddenException(
            'You do not own the venue for this booking',
          );
        }
        if (dto.status === BookingStatus.CONFIRMED) {
  throw new BadRequestException(
    'Booking chỉ được xác nhận sau khi thanh toán thành công',
  );
}

        const now = new Date();

        assertValidStatusTransition({
          currentStatus: booking.status,
          nextStatus: dto.status,
          startAt: booking.startAt,
          endAt: booking.endAt,
          now,
        });

        const cancellationFields =
          dto.status === BookingStatus.CANCELLED ||
          dto.status === BookingStatus.REJECTED
            ? {
                cancelReason: dto.reason?.trim() || null,
                cancelledAt: now,
                cancelledById: user.id,
              }
            : {};

        const updated = await tx.booking.updateMany({
          where: {
            id: booking.id,
            status: booking.status,
          },
          data: {
            status: dto.status,
            ...cancellationFields,
          },
        });

        if (updated.count === 0) {
          throw new ConflictException(
            'Booking status changed concurrently; please retry',
          );
        }

        return tx.booking.findUniqueOrThrow({
          where: { id: booking.id },
          include: bookingDetailInclude,
        });
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: 5000,
        timeout: 20000,
      },
    );
  }

  private buildDateRangeFilter(
    rawDateFrom?: string,
    rawDateTo?: string,
    legacyDate?: string,
  ): Prisma.BookingWhereInput {
    const dateFrom = rawDateFrom ?? rawDateTo ?? legacyDate;
    const dateTo = rawDateTo ?? rawDateFrom ?? legacyDate;

    if (!dateFrom || !dateTo) {
      return {};
    }

    if (!isValidDateString(dateFrom)) {
      throw new BadRequestException(
        `Invalid dateFrom filter "${dateFrom}"`,
      );
    }

    if (!isValidDateString(dateTo)) {
      throw new BadRequestException(
        `Invalid dateTo filter "${dateTo}"`,
      );
    }

    if (dateFrom > dateTo) {
      throw new BadRequestException(
        'dateFrom must be on or before dateTo',
      );
    }

    const rangeStart = buildDateTimeFromLocal(dateFrom, '00:00');
    const rangeEnd = buildDateTimeFromLocal(
      addDaysToDateString(dateTo, 1),
      '00:00',
    );

    return {
      startAt: { lt: rangeEnd },
      endAt: { gt: rangeStart },
    };
  }
}
