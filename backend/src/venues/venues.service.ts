
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { BookingStatus, Prisma, VenueStatus } from "@prisma/client";
import { ReviewCourtClosureDto } from './dto/review-court-closure.dto';
import { PrismaService } from "../prisma/prisma.service";
import { ProcessRefundDto } from './dto/process-refund.dto';
import {
  CreateCourtDto,
  CourtOperatingWindowDto,
  UpdateCourtDto,
} from "./dto/court.dto";
import { CreateMaintenanceBlockDto } from "./dto/maintenance.dto";
import { CreatePricingRuleDto } from "./dto/pricing.dto";
import { VenueApprovalDto } from "./dto/venue-approval.dto";
import {
  CreateVenueDto,
  OpeningHourDto,
  UpdateVenueDto,
} from "./dto/venue.dto";
import { CreateCourtClosureRequestDto } from './dto/court-closure.dto';
const venueSummary = {
  id: true,
  name: true,
  address: true,
  description: true,
  imageUrls: true,
  videoUrls: true,
  sportTypes: true,
  status: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.VenueSelect;

@Injectable()
export class VenuesService {
  constructor(private readonly prisma: PrismaService) {}

  // =========================
  // VENUE
  // =========================

  listPublicVenues() {
    return this.prisma.venue.findMany({
      where: {
        status: VenueStatus.APPROVED,
        isActive: true,
      },
      select: {
        ...venueSummary,
        courts: {
          where: { isActive: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  listOwnerVenues(ownerId: string) {
    return this.prisma.venue.findMany({
      where: { ownerId },
      include: {
        courts: {
          orderBy: { createdAt: "asc" },
        },
        openingHours: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }

  listPendingVenues() {
    return this.prisma.venue.findMany({
      where: { status: VenueStatus.PENDING },
      select: {
        ...venueSummary,
        owner: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async createVenue(ownerId: string, dto: CreateVenueDto) {
    const { openingHours, ...venueData } = dto;

    if (openingHours) {
      this.validateOpeningHours(openingHours);
    }

    return this.prisma.venue.create({
      data: {
        ...venueData,
        ownerId,
        status: VenueStatus.PENDING,
        ...(openingHours?.length
          ? {
              openingHours: {
                create: openingHours,
              },
            }
          : {}),
      },
      select: venueSummary,
    });
  }

  async processRefund(
  adminId: string,
  refundId: string,
  dto: ProcessRefundDto,
) {
  const now = new Date();

  const result = await this.prisma.refund.updateMany({
    where: {
      id: refundId,
      status: { in: ['REQUESTED', 'PROCESSING'] },
    },
    data: {
      status: dto.status,
      processedById: adminId,
      processedAt: now,
      transactionReference:
        dto.transactionReference?.trim() || null,
    },
  });

  if (result.count === 0) {
    const existing = await this.prisma.refund.findUnique({
      where: { id: refundId },
    });

    if (!existing) {
      throw new NotFoundException('Không tìm thấy yêu cầu hoàn tiền');
    }

    throw new BadRequestException(
      'Yêu cầu hoàn tiền này đã được xử lý',
    );
  }

  return this.prisma.refund.findUnique({
    where: { id: refundId },
    include: {
      booking: {
        include: {
          user: {
            select: { id: true, fullName: true, email: true },
          },
          court: {
            select: {
              id: true,
              name: true,
              venue: { select: { id: true, name: true } },
            },
          },
        },
      },
      processedBy: {
        select: { id: true, fullName: true, email: true },
      },
    },
  });
}
  async updateVenue(
    ownerId: string,
    venueId: string,
    dto: UpdateVenueDto,
  ) {
    await this.getOwnedVenue(ownerId, venueId);

    const { openingHours, ...venueData } = dto;

    if (openingHours) {
      this.validateOpeningHours(openingHours);
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.venue.update({
        where: { id: venueId },
        data: venueData,
      });

      if (openingHours) {
        await tx.venueOpeningHour.deleteMany({
          where: { venueId },
        });

        if (openingHours.length > 0) {
          await tx.venueOpeningHour.createMany({
            data: openingHours.map((hour) => ({
              ...hour,
              venueId,
            })),
          });
        }
      }

      return tx.venue.findUniqueOrThrow({
        where: { id: venueId },
        select: venueSummary,
      });
    });
  }

async reviewCourtClosureRequest(
  adminId: string,
  requestId: string,
  dto: ReviewCourtClosureDto,
) {
  const now = new Date();

  return this.prisma.$transaction(async (tx) => {
    // Chỉ cho phép xử lý yêu cầu đang chờ duyệt
    const result = await tx.courtClosureRequest.updateMany({
      where: {
        id: requestId,
        status: 'PENDING',
      },
      data: {
        status: dto.status,
        adminNote: dto.adminNote?.trim() || null,
        reviewedById: adminId,
        reviewedAt: now,
      },
    });

    if (result.count === 0) {
      const existing = await tx.courtClosureRequest.findUnique({
        where: { id: requestId },
      });

      if (!existing) {
        throw new NotFoundException('Không tìm thấy yêu cầu đóng sân');
      }

      throw new BadRequestException('Yêu cầu này đã được xử lý');
    }

    const closureRequest = await tx.courtClosureRequest.findUniqueOrThrow({
      where: { id: requestId },
    });

    // Nếu từ chối thì không xử lý booking
    if (dto.status === 'REJECTED') {
      return {
        closureRequest,
        cancelledBookings: 0,
        refundsCreated: 0,
      };
    }

    // Duyệt đóng sân
    await tx.court.update({
      where: { id: closureRequest.courtId },
      data: { isActive: false },
    });

    // Tìm booking chưa kết thúc của riêng sân này
    const affectedBookings = await tx.booking.findMany({
      where: {
        courtId: closureRequest.courtId,
        startAt: { gt: now },
        status: { in: ['PENDING', 'CONFIRMED'] },
      },
    });

    let cancelledBookings = 0;
    let refundsCreated = 0;

    for (const booking of affectedBookings) {
      // Hủy booking bị ảnh hưởng
      await tx.booking.update({
        where: { id: booking.id },
        data: {
          status: 'CANCELLED',
          cancelReason: `Sân đóng cửa: ${closureRequest.reason}`,
          cancelledAt: now,
          cancelledById: adminId,
        },
      });

      cancelledBookings++;

      // Chỉ booking đã thanh toán (CONFIRMED) mới tạo yêu cầu hoàn tiền
      if (booking.status === 'CONFIRMED') {
        const existingRefund = await tx.refund.findUnique({
          where: { bookingId: booking.id },
        });

        if (!existingRefund) {
          await tx.refund.create({
            data: {
              bookingId: booking.id,
              closureRequestId: closureRequest.id,
              amount: booking.totalPrice,
              reason: `Hoàn tiền do sân đóng cửa: ${closureRequest.reason}`,
              status: 'REQUESTED',
            },
          });

          refundsCreated++;
        }
      }
    }

    return {
      closureRequest,
      cancelledBookings,
      refundsCreated,
    };
  });
}
  async listRefunds(status?: 'REQUESTED' | 'PROCESSING' | 'COMPLETED' | 'REJECTED') {
  return this.prisma.refund.findMany({
    where: status ? { status } : {},
    include: {
      booking: {
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
          court: {
            select: {
              id: true,
              name: true,
              venue: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
          bookingOrder: true,
        },
      },
      closureRequest: {
        select: {
          id: true,
          reason: true,
          status: true,
        },
      },
      processedBy: {
        select: {
          id: true,
          fullName: true,
          email: true,
        },
      },
    },
    orderBy: {
      createdAt: 'desc',
    },
  });
}
  async deactivateVenue(ownerId: string, venueId: string) {
    const venue = await this.prisma.venue.findFirst({
      where: {
        id: venueId,
        ownerId,
      },
      include: {
        courts: {
          select: {
            id: true,
            _count: {
              select: {
                bookings: true,
                reviews: true,
              },
            },
          },
        },
      },
    });

    if (!venue) {
      throw new NotFoundException("Không tìm thấy cụm sân");
    }

    const hasHistory = venue.courts.some(
      (court) =>
        court._count.bookings > 0 ||
        court._count.reviews > 0,
    );

    if (hasHistory) {
      await this.prisma.venue.update({
        where: { id: venueId },
        data: { isActive: false },
      });

      return {
        id: venueId,
        deleted: false,
        isActive: false,
        message:
          "Cụm sân đã có lịch sử đặt sân hoặc đánh giá. Hệ thống đã chuyển sang trạng thái ngừng hoạt động để bảo toàn dữ liệu.",
      };
    }

    await this.prisma.$transaction(async (tx) => {
      const courtIds = venue.courts.map((court) => court.id);

      if (courtIds.length > 0) {
        await tx.pricingRule.deleteMany({
          where: { courtId: { in: courtIds } },
        });

        await tx.maintenanceBlock.deleteMany({
          where: { courtId: { in: courtIds } },
        });

        await tx.court.deleteMany({
          where: { venueId },
        });
      }

      await tx.venueOpeningHour.deleteMany({
        where: { venueId },
      });

      await tx.venue.delete({
        where: { id: venueId },
      });
    });

    return {
      id: venueId,
      deleted: true,
      message: "Đã xóa cụm sân thành công",
    };
  }

  async setApproval(venueId: string, dto: VenueApprovalDto) {
    const venue = await this.getVenue(venueId);

    if (dto.status === VenueStatus.APPROVED) {
      return this.prisma.$transaction(async (tx) => {
        const approvedVenue = await tx.venue.update({
          where: { id: venueId },
          data: { status: dto.status },
          select: venueSummary,
        });

        await tx.user.update({
          where: { id: venue.ownerId },
          data: { role: "OWNER" },
        });

        return approvedVenue;
      });
    }

    return this.prisma.venue.update({
      where: { id: venueId },
      data: { status: dto.status },
      select: venueSummary,
    });
  }

  // =========================
  // COURT
  // =========================

  async listVenueCourts(venueId: string) {
    const venue = await this.prisma.venue.findFirst({
      where: {
        id: venueId,
        status: VenueStatus.APPROVED,
        isActive: true,
      },
    });

    if (!venue) {
      throw new NotFoundException("Venue not found");
    }

    return this.prisma.court.findMany({
      where: {
        venueId,
        isActive: true,
      },
      include: {
  pricingRules: true,
  operatingWindows: {
    orderBy: { opensAt: "asc" },
  },
},
      orderBy: { createdAt: "asc" },
    });
  }

  // Danh sách sân dành riêng cho chủ sân quản lý.
  // Bao gồm cả sân đang hoạt động và sân đã ngừng hoạt động.

async listCourtsForManagement(
  venueId: string,
  ownerId: string,
) {
  await this.getOwnedVenue(ownerId, venueId);

  return this.prisma.court.findMany({
    where: { venueId },
    include: {
      pricingRules: {
        orderBy: [
          { type: "asc" },
          { weekday: "asc" },
          { startsAt: "asc" },
        ],
      },
      operatingWindows: {
        orderBy: { opensAt: "asc" },
      },
    },
    orderBy: { createdAt: "asc" },
  });
}

async createCourt(
  ownerId: string,
  venueId: string,
  dto: CreateCourtDto,
) {
  await this.getOwnedVenue(ownerId, venueId);

  const {
    operatingWindows,
    pricePerHour,
    ...courtData
  } = dto;

  if (operatingWindows !== undefined) {
    this.validateCourtOperatingWindows(operatingWindows);
  }

  return this.prisma.$transaction(async (tx) => {
    return tx.court.create({
      data: {
        ...courtData,
        venueId,
        ...(pricePerHour !== undefined
          ? {
              pricePerHour: new Prisma.Decimal(pricePerHour),
            }
          : {}),
        ...(operatingWindows?.length
          ? {
              operatingWindows: {
                create: operatingWindows,
              },
            }
          : {}),
      },
      include: {
        pricingRules: true,
        operatingWindows: {
          orderBy: { opensAt: "asc" },
        },
      },
    });
  });
}

async updateCourt(
  ownerId: string,
  courtId: string,
  dto: UpdateCourtDto,
) {
  await this.getOwnedCourt(ownerId, courtId);

  const {
    operatingWindows,
    pricePerHour,
    ...courtData
  } = dto;

  if (operatingWindows !== undefined) {
    this.validateCourtOperatingWindows(operatingWindows);
  }

  return this.prisma.$transaction(async (tx) => {
    await tx.court.update({
      where: { id: courtId },
      data: {
        ...courtData,
        ...(pricePerHour !== undefined
          ? {
              pricePerHour: new Prisma.Decimal(pricePerHour),
            }
          : {}),
      },
    });

    // Chỉ thay thế khung giờ khi frontend thực sự gửi trường này.
    if (operatingWindows !== undefined) {
      await tx.courtOperatingWindow.deleteMany({
        where: { courtId },
      });

      if (operatingWindows.length > 0) {
        await tx.courtOperatingWindow.createMany({
          data: operatingWindows.map((window) => ({
            courtId,
            opensAt: window.opensAt,
            closesAt: window.closesAt,
          })),
        });
      }
    }

    return tx.court.findUniqueOrThrow({
      where: { id: courtId },
      include: {
        pricingRules: true,
        operatingWindows: {
          orderBy: { opensAt: "asc" },
        },
      },
    });
  });
}



async createCourtClosureRequest(
  ownerId: string,
  courtId: string,
  dto: CreateCourtClosureRequestDto,
) {
  const court = await this.getOwnedCourt(ownerId, courtId);

  if (!court.isActive) {
    throw new BadRequestException(
      'Sân này đã ngừng hoạt động',
    );
  }

  const reason = dto.reason.trim();

  if (!reason) {
    throw new BadRequestException(
      'Vui lòng nhập lý do đóng sân',
    );
  }

  const existingRequest =
    await this.prisma.courtClosureRequest.findFirst({
      where: {
        courtId,
        status: 'PENDING',
      },
    });

  if (existingRequest) {
    throw new ConflictException(
      'Sân này đã có yêu cầu đóng sân đang chờ duyệt',
    );
  }

  return this.prisma.courtClosureRequest.create({
    data: {
      courtId,
      requestedById: ownerId,
      reason,
    },
    include: {
      court: {
        select: {
          id: true,
          name: true,
          venue: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
      requestedBy: {
        select: {
          id: true,
          fullName: true,
          email: true,
        },
      },
    },
  });
}


async listCourtClosureRequests(status?: 'PENDING' | 'APPROVED' | 'REJECTED') {
  return this.prisma.courtClosureRequest.findMany({
    where: status ? { status } : {},
    include: {
      court: {
        select: {
          id: true,
          name: true,
          isActive: true,
          venue: {
            select: {
              id: true,
              name: true,
              owner: {
                select: {
                  id: true,
                  fullName: true,
                  email: true,
                },
              },
            },
          },
        },
      },
      requestedBy: {
        select: {
          id: true,
          fullName: true,
          email: true,
        },
      },
      reviewedBy: {
        select: {
          id: true,
          fullName: true,
          email: true,
        },
      },
    },
    orderBy: {
      createdAt: 'desc',
    },
  });
}


  // =========================
  // OPENING HOURS
  // =========================

  async getOpeningHours(venueId: string, ownerId?: string) {
    if (ownerId) {
      await this.getOwnedVenue(ownerId, venueId);
    } else {
      const venue = await this.prisma.venue.findFirst({
        where: {
          id: venueId,
          status: VenueStatus.APPROVED,
          isActive: true,
        },
      });

      if (!venue) {
        throw new NotFoundException("Venue not found");
      }
    }

    return this.prisma.venueOpeningHour.findMany({
      where: { venueId },
      orderBy: { weekday: "asc" },
    });
  }

  async replaceOpeningHours(
    ownerId: string,
    venueId: string,
    hours: OpeningHourDto[],
  ) {
    await this.getOwnedVenue(ownerId, venueId);
    this.validateOpeningHours(hours);

    return this.prisma.$transaction(async (tx) => {
      await tx.venueOpeningHour.deleteMany({
        where: { venueId },
      });

      if (hours.length > 0) {
        await tx.venueOpeningHour.createMany({
          data: hours.map((hour) => ({
            ...hour,
            venueId,
          })),
        });
      }

      return tx.venueOpeningHour.findMany({
        where: { venueId },
        orderBy: { weekday: "asc" },
      });
    });
  }

  private validateOpeningHours(hours: OpeningHourDto[]) {
    const weekdays = hours.map(({ weekday }) => weekday);

    if (
      weekdays.some(
        (day) =>
          !Number.isInteger(day) ||
          day < 0 ||
          day > 6,
      ) ||
      new Set(weekdays).size !== weekdays.length
    ) {
      throw new BadRequestException(
        "Opening hours must contain unique weekdays from 0 to 6",
      );
    }

    for (const hour of hours) {
      if (
        !hour.isClosed &&
        (!this.isTime(hour.opensAt) ||
          !this.isTime(hour.closesAt) ||
          hour.opensAt >= hour.closesAt)
      ) {
        throw new BadRequestException(
          "Opening time must be earlier than closing time",
        );
      }
    }
  }

  // =========================
  // PRICING RULES
  // =========================

  async listPricingRules(courtId: string, ownerId?: string) {
    await this.getCourtForRead(courtId, ownerId);

    return this.prisma.pricingRule.findMany({
      where: { courtId },
      orderBy: [
        { type: "asc" },
        { weekday: "asc" },
        { startsAt: "asc" },
      ],
    });
  }

  async createPricingRule(
    ownerId: string,
    courtId: string,
    dto: CreatePricingRuleDto,
  ) {
    await this.getOwnedCourt(ownerId, courtId);

    if (
      !this.isTime(dto.startsAt) ||
      !this.isTime(dto.endsAt) ||
      dto.startsAt >= dto.endsAt
    ) {
      throw new BadRequestException(
        "Thời gian bắt đầu phải nhỏ hơn thời gian kết thúc",
      );
    }

    if (dto.pricePerHour <= 0) {
      throw new BadRequestException(
        "Giá thuê phải lớn hơn 0",
      );
    }

    return this.prisma.pricingRule.create({
      data: {
        ...dto,
        pricePerHour: new Prisma.Decimal(dto.pricePerHour),
        courtId,
      },
    });
  }

  async deletePricingRule(
    ownerId: string,
    courtId: string,
    ruleId: string,
  ) {
    await this.getOwnedCourt(ownerId, courtId);

    const rule = await this.prisma.pricingRule.findFirst({
      where: {
        id: ruleId,
        courtId,
      },
    });

    if (!rule) {
      throw new NotFoundException("Pricing rule not found");
    }

    await this.prisma.pricingRule.delete({
      where: { id: ruleId },
    });

    return {
      id: ruleId,
      deleted: true,
    };
  }

  // =========================
  // MAINTENANCE BLOCKS
  // =========================

  async listMaintenanceBlocks(
    courtId: string,
    ownerId?: string,
  ) {
    await this.getCourtForRead(courtId, ownerId);

    return this.prisma.maintenanceBlock.findMany({
      where: { courtId },
      orderBy: { startAt: "asc" },
    });
  }

  async createMaintenanceBlock(
    ownerId: string,
    courtId: string,
    dto: CreateMaintenanceBlockDto,
  ) {
    await this.getOwnedCourt(ownerId, courtId);

    const startAt = new Date(dto.startAt);
    const endAt = new Date(dto.endAt);

    if (
      Number.isNaN(startAt.getTime()) ||
      Number.isNaN(endAt.getTime()) ||
      startAt >= endAt
    ) {
      throw new BadRequestException(
        "Maintenance end time must be after start time",
      );
    }

    const [existingBlock, existingBooking] = await Promise.all([
      this.prisma.maintenanceBlock.findFirst({
        where: {
          courtId,
          startAt: { lt: endAt },
          endAt: { gt: startAt },
        },
      }),

      this.prisma.booking.findFirst({
        where: {
          courtId,
          status: {
            in: [
              BookingStatus.PENDING,
              BookingStatus.CONFIRMED,
            ],
          },
          startAt: { lt: endAt },
          endAt: { gt: startAt },
        },
      }),
    ]);

    if (existingBlock || existingBooking) {
      throw new ConflictException(
        "Maintenance time conflicts with an existing block or booking",
      );
    }

    return this.prisma.maintenanceBlock.create({
      data: {
        courtId,
        startAt,
        endAt,
        reason: dto.reason,
      },
    });
  }

  async deleteMaintenanceBlock(
    ownerId: string,
    courtId: string,
    blockId: string,
  ) {
    await this.getOwnedCourt(ownerId, courtId);

    const block = await this.prisma.maintenanceBlock.findFirst({
      where: {
        id: blockId,
        courtId,
      },
    });

    if (!block) {
      throw new NotFoundException("Maintenance block not found");
    }

    await this.prisma.maintenanceBlock.delete({
      where: { id: blockId },
    });

    return {
      id: blockId,
      deleted: true,
    };
  }

  // =========================
  // OWNERSHIP / PRIVATE HELPERS
  // =========================

  async getOwnedVenue(ownerId: string, venueId: string) {
    const venue = await this.prisma.venue.findFirst({
      where: {
        id: venueId,
        ownerId,
      },
    });

    if (!venue) {
      throw new NotFoundException("Venue not found");
    }

    return venue;
  }

  private async getOwnedCourt(
    ownerId: string,
    courtId: string,
  ) {
    const court = await this.prisma.court.findFirst({
      where: {
        id: courtId,
        venue: {
          ownerId,
        },
      },
    });

    if (!court) {
      throw new NotFoundException("Court not found");
    }

    return court;
  }

  private async getPublicCourt(courtId: string) {
    const court = await this.prisma.court.findFirst({
      where: {
        id: courtId,
        isActive: true,
        venue: {
          status: VenueStatus.APPROVED,
          isActive: true,
        },
      },
    });

    if (!court) {
      throw new NotFoundException("Court not found");
    }

    return court;
  }

  private async getCourtForRead(
    courtId: string,
    ownerId?: string,
  ) {
    return ownerId
      ? this.getOwnedCourt(ownerId, courtId)
      : this.getPublicCourt(courtId);
  }

  private async getVenue(venueId: string) {
    const venue = await this.prisma.venue.findUnique({
      where: { id: venueId },
    });

    if (!venue) {
      throw new NotFoundException("Venue not found");
    }

    return venue;
  }

private validateCourtOperatingWindows(
  windows: CourtOperatingWindowDto[],
) {
  if (windows.length === 0) {
    return;
  }

  for (const window of windows) {
    if (
      !this.isTime(window.opensAt) ||
      !this.isTime(window.closesAt) ||
      window.opensAt >= window.closesAt
    ) {
      throw new BadRequestException(
        "Giờ mở cửa phải nhỏ hơn giờ đóng cửa và đúng định dạng HH:mm",
      );
    }
  }

  const sortedWindows = [...windows].sort(
    (a, b) => a.opensAt.localeCompare(b.opensAt),
  );

  for (let i = 1; i < sortedWindows.length; i++) {
    const previous = sortedWindows[i - 1];
    const current = sortedWindows[i];

    if (current.opensAt < previous.closesAt) {
      throw new BadRequestException(
        "Các khung giờ hoạt động không được chồng lấn",
      );
    }
  }
}

  private isTime(value: string): boolean {
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  }
}
