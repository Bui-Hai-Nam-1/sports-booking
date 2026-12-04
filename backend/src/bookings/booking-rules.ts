
import { BadRequestException } from '@nestjs/common';
import { BookingStatus, PricingType } from '@prisma/client';
import type { AppRole } from '../common/auth/auth.types';
import type { TimeInterval } from '../common/types/api.types';
import {
  ACTIVE_BLOCKING_BOOKING_STATUSES,
  isValidDateString,
  isValidTimeString,
  type AvailabilitySlot,
  type BookingTransitionMap,
  type BookingWindow,
  type DayAvailabilityRow,
  type MaintenanceWindow,
  type OpeningHourWindow,
  type PricingRuleWindow,
  type SlotStatus,
} from './booking.types';

/** Múi giờ mặc định của dự án: Asia/Ho_Chi_Minh (+07:00). */
export const VN_TIMEZONE_OFFSET_MINUTES = 7 * 60;

/** Mỗi slot đặt sân dài 30 phút. */
export const SLOT_DURATION_MINUTES = 30;

/** Tối đa 12 slot liên tiếp, tương đương 6 giờ. */
export const MAX_CONSECUTIVE_SLOTS = 12;

export const CANCELLATION_DEADLINE_HOURS = 2;
export const DEFAULT_FALLBACK_PRICE_PER_HOUR = 100000;

/** Giờ mặc định để hiển thị lịch sân; không lấy từ openingHours trong database. */
export const DEFAULT_OPENS_AT = '06:00';
export const DEFAULT_CLOSES_AT = '22:00';

export const BOOKING_STATUS_TRANSITIONS: BookingTransitionMap = {
  [BookingStatus.PENDING]: [
    BookingStatus.CONFIRMED,
    BookingStatus.REJECTED,
    BookingStatus.CANCELLED,
  ],
  [BookingStatus.CONFIRMED]: [
    BookingStatus.COMPLETED,
    BookingStatus.CANCELLED,
  ],
  [BookingStatus.COMPLETED]: [],
  [BookingStatus.CANCELLED]: [],
  [BookingStatus.REJECTED]: [],
};

/**
 * Chuyển HH:mm thành số phút tính từ 00:00.
 */
export function timeToMinutes(value: string, allow24 = false): number {
  if (!isValidTimeString(value, allow24)) {
    throw new BadRequestException(
      `Invalid time format "${value}", expected HH:mm`,
    );
  }

  if (value === '24:00') {
    return 24 * 60;
  }

  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

/**
 * Chuyển số phút thành HH:mm.
 */
export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, totalMinutes));
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/**
 * Tạo Date từ ngày và giờ địa phương theo múi giờ cấu hình.
 */
export function buildDateTimeFromLocal(
  dateStr: string,
  timeStr: string,
  offsetMinutes: number = VN_TIMEZONE_OFFSET_MINUTES,
): Date {
  if (!isValidDateString(dateStr)) {
    throw new BadRequestException(
      `Invalid date "${dateStr}", expected YYYY-MM-DD`,
    );
  }

  const minutes = timeToMinutes(timeStr, true);
  const [year, month, day] = dateStr.split('-').map(Number);

  const utcMs =
    Date.UTC(year, month - 1, day, 0, 0, 0, 0) +
    (minutes - offsetMinutes) * 60_000;

  return new Date(utcMs);
}

/**
 * Lấy ngày, thứ và số phút trong ngày theo múi giờ địa phương.
 */
export function extractLocalCalendarParts(
  date: Date,
  offsetMinutes: number = VN_TIMEZONE_OFFSET_MINUTES,
): { date: string; weekday: number; minutesOfDay: number } {
  const shifted = new Date(date.getTime() + offsetMinutes * 60_000);

  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');

  return {
    date: `${year}-${month}-${day}`,
    weekday: shifted.getUTCDay(),
    minutesOfDay:
      shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
  };
}

/**
 * Cộng ngày vào chuỗi YYYY-MM-DD.
 */
export function addDaysToDateString(
  baseDateStr: string,
  dayDelta: number,
): string {
  if (!isValidDateString(baseDateStr)) {
    throw new BadRequestException(`Invalid date "${baseDateStr}"`);
  }

  const [year, month, day] = baseDateStr.split('-').map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + dayDelta));

  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');

  return `${y}-${m}-${d}`;
}

/**
 * Kiểm tra hai khoảng thời gian có giao nhau hay không.
 * Hai khoảng chạm nhau ở điểm đầu/cuối vẫn được xem là không giao nhau.
 */
export function intervalsOverlap(
  a: TimeInterval,
  b: TimeInterval,
): boolean {
  return (
    a.startAt.getTime() < b.endAt.getTime() &&
    b.startAt.getTime() < a.endAt.getTime()
  );
}

/**
 * Chuyển giá Prisma Decimal hoặc giá dạng chuỗi thành number.
 */
export function toNumericPrice(
  value: number | string | { toString(): string },
): number {
  const numeric =
    typeof value === 'number' ? value : Number(value.toString());

  return Number.isFinite(numeric)
    ? Math.round(numeric * 100) / 100
    : 0;
}
export interface CourtOperatingWindowInput {
  opensAt: string;
  closesAt: string;
}

/**
 * Tính tiền theo một mức giá cố định của sân.
 * Mỗi segment là 30 phút.
 */
export function calculateFixedBookingTotalPrice(params: {
  segments: ReadonlyArray<TimeInterval>;
  pricePerHour: number | string | { toString(): string };
}): {
  totalPrice: number;
  breakdown: ReadonlyArray<{
    startAt: string;
    endAt: string;
    price: number;
    pricingType: PricingType;
  }>;
} {
  const { segments, pricePerHour } = params;
  const hourlyPrice = toNumericPrice(pricePerHour);

  if (!Number.isFinite(hourlyPrice) || hourlyPrice <= 0) {
    throw new BadRequestException('Invalid court hourly price');
  }

  if (segments.length === 0) {
    throw new BadRequestException(
      'At least one booking segment is required',
    );
  }

  const breakdown = segments.map((segment) => {
    const durationMinutes =
      (segment.endAt.getTime() - segment.startAt.getTime()) / 60_000;

    if (
      !Number.isFinite(durationMinutes) ||
      durationMinutes !== SLOT_DURATION_MINUTES
    ) {
      throw new BadRequestException('Each segment must be 30 minutes');
    }

    return {
      startAt: segment.startAt.toISOString(),
      endAt: segment.endAt.toISOString(),
      price: Math.round((hourlyPrice / 2) * 100) / 100,
      pricingType: PricingType.STANDARD,
    };
  });

  return {
    totalPrice: Math.round(
      breakdown.reduce((sum, item) => sum + item.price, 0) * 100,
    ) / 100,
    breakdown,
  };
}

/**
 * Kiểm tra toàn bộ khoảng đặt có nằm trong một khung hoạt động của sân.
 */
export function isWithinCourtOperatingWindow(params: {
  startAt: Date;
  endAt: Date;
  operatingWindows: ReadonlyArray<CourtOperatingWindowInput>;
  offsetMinutes?: number;
}): boolean {
  const {
    startAt,
    endAt,
    operatingWindows,
    offsetMinutes = VN_TIMEZONE_OFFSET_MINUTES,
  } = params;

  if (
    Number.isNaN(startAt.getTime()) ||
    Number.isNaN(endAt.getTime()) ||
    startAt.getTime() >= endAt.getTime()
  ) {
    return false;
  }

  const start = extractLocalCalendarParts(startAt, offsetMinutes);
  const end = extractLocalCalendarParts(endAt, offsetMinutes);

  if (start.date !== end.date) {
    return false;
  }

  return operatingWindows.some((window) => {
    try {
      const opens = timeToMinutes(window.opensAt);
      const closes = timeToMinutes(window.closesAt);

      return (
        opens < closes &&
        start.minutesOfDay >= opens &&
        end.minutesOfDay <= closes
      );
    } catch {
      return false;
    }
  });
}
/**
 * Giữ hàm cũ để tương thích với các nơi đang gọi.
 *
 * openingHours vẫn được giữ trong database và type,
 * nhưng không còn được dùng để giới hạn giờ đặt sân.
 */
export function resolveDayOpeningWindow(
  _weekday: number,
  _openingHours: ReadonlyArray<OpeningHourWindow>,
): {
  isClosed: boolean;
  opensAt: string | null;
  closesAt: string | null;
} {
  return {
    isClosed: false,
    opensAt: DEFAULT_OPENS_AT,
    closesAt: DEFAULT_CLOSES_AT,
  };
}

/**
 * Tìm giá theo khung giờ.
 *
 * Quy tắc mới sử dụng STANDARD + weekday null cho tất cả các ngày.
 * Các loại WEEKEND, PEAK và weekday cũ vẫn được giữ để tương thích dữ liệu.
 */
export function resolveSlotPricing(
  slotStartMinutes: number,
  slotEndMinutes: number,
  _weekday: number,
  rules: ReadonlyArray<PricingRuleWindow>,
): { price: number; pricingType: PricingType } {
  const coveringRules = rules.filter((rule) => {
    const ruleStart = timeToMinutes(rule.startsAt);
    const ruleEnd = timeToMinutes(rule.endsAt, true);

    return (
      ruleStart <= slotStartMinutes &&
      slotEndMinutes <= ruleEnd
    );
  });

  if (coveringRules.length > 0) {
    const ranked = [...coveringRules].sort((a, b) => {
      // Ưu tiên STANDARD vì đây là loại dùng cho cấu hình giá mới.
      const score = (type: PricingType) =>
        type === PricingType.STANDARD
          ? 3
          : type === PricingType.PEAK
            ? 2
            : 1;

      return score(b.type) - score(a.type);
    });

    return {
      price: toNumericPrice(ranked[0].pricePerHour),
      pricingType: ranked[0].type,
    };
  }

  return {
    price: DEFAULT_FALLBACK_PRICE_PER_HOUR,
    pricingType: PricingType.STANDARD,
  };
}

/**
 * Tách một khoảng thời gian theo các mốc bắt đầu/kết thúc của bảng giá.
 * Nhờ đó một booking có thể đi qua nhiều khung giá khác nhau.
 */
function splitIntervalByPricingRules(
  interval: TimeInterval,
  rules: ReadonlyArray<PricingRuleWindow>,
  offsetMinutes: number,
): ReadonlyArray<TimeInterval> {
  const startParts = extractLocalCalendarParts(
    interval.startAt,
    offsetMinutes,
  );
  const endParts = extractLocalCalendarParts(
    interval.endAt,
    offsetMinutes,
  );

  if (startParts.date !== endParts.date) {
    throw new BadRequestException('Booking cannot span across midnight');
  }

  const boundaries = new Set<number>([
    startParts.minutesOfDay,
    endParts.minutesOfDay,
  ]);

  for (const rule of rules) {
    const ruleStart = timeToMinutes(rule.startsAt);
    const ruleEnd = timeToMinutes(rule.endsAt, true);

    if (
      ruleStart > startParts.minutesOfDay &&
      ruleStart < endParts.minutesOfDay
    ) {
      boundaries.add(ruleStart);
    }

    if (
      ruleEnd > startParts.minutesOfDay &&
      ruleEnd < endParts.minutesOfDay
    ) {
      boundaries.add(ruleEnd);
    }
  }

  const sorted = [...boundaries].sort((a, b) => a - b);

  return sorted.slice(0, -1).map((startMinute, index) => {
    const endMinute = sorted[index + 1];

    return {
      startAt: buildDateTimeFromLocal(
        startParts.date,
        minutesToTime(startMinute),
        offsetMinutes,
      ),
      endAt: buildDateTimeFromLocal(
        startParts.date,
        minutesToTime(endMinute),
        offsetMinutes,
      ),
    };
  });
}

/**
 * Tạo lịch khả dụng theo từng slot 30 phút.
 *
 * openingHours được giữ dưới dạng tham số tùy chọn để tương thích
 * với những service cũ đang truyền tham số này.
 */
export function buildDayAvailabilityRow(params: {
  dateStr: string;
  openingHours?: ReadonlyArray<OpeningHourWindow>;
  pricingRules: ReadonlyArray<PricingRuleWindow>;
  maintenanceBlocks: ReadonlyArray<MaintenanceWindow>;
  bookings: ReadonlyArray<BookingWindow>;
  now?: Date;
  offsetMinutes?: number;
}): DayAvailabilityRow {
  const {
    dateStr,
    pricingRules,
    maintenanceBlocks,
    bookings,
    now = new Date(),
    offsetMinutes = VN_TIMEZONE_OFFSET_MINUTES,
  } = params;

  const midnightUtc = buildDateTimeFromLocal(
    dateStr,
    '00:00',
    offsetMinutes,
  );
  const { weekday } = extractLocalCalendarParts(
    midnightUtc,
    offsetMinutes,
  );

  const openMinutes = timeToMinutes(DEFAULT_OPENS_AT);
  const closeMinutes = timeToMinutes(DEFAULT_CLOSES_AT);

  const activeBookings = bookings.filter((booking) =>
    ACTIVE_BLOCKING_BOOKING_STATUSES.includes(booking.status),
  );

  const slots: AvailabilitySlot[] = [];

  for (
    let cursor = openMinutes;
    cursor + SLOT_DURATION_MINUTES <= closeMinutes;
    cursor += SLOT_DURATION_MINUTES
  ) {
    const slotEnd = cursor + SLOT_DURATION_MINUTES;
    const startTime = minutesToTime(cursor);
    const endTime = minutesToTime(slotEnd);

    const startAt = buildDateTimeFromLocal(
      dateStr,
      startTime,
      offsetMinutes,
    );
    const endAt = buildDateTimeFromLocal(
      dateStr,
      endTime,
      offsetMinutes,
    );

    const slotInterval: TimeInterval = { startAt, endAt };

    const maintenanceMatch = maintenanceBlocks.find((block) =>
      intervalsOverlap(slotInterval, block),
    );

    const bookingMatch = activeBookings.find((booking) =>
      intervalsOverlap(slotInterval, booking),
    );

    const isPast = startAt.getTime() <= now.getTime();

    // Tính giá thực tế cho 30 phút, kể cả khi slot đi qua ranh giới giá.
    const pricingParts = splitIntervalByPricingRules(
      slotInterval,
      pricingRules,
      offsetMinutes,
    );

    let slotTotal = 0;
    let firstPricingType: PricingType = PricingType.STANDARD;

    for (let index = 0; index < pricingParts.length; index += 1) {
      const part = pricingParts[index];
      const partStart = extractLocalCalendarParts(
        part.startAt,
        offsetMinutes,
      );
      const partEnd = extractLocalCalendarParts(
        part.endAt,
        offsetMinutes,
      );

      const pricing = resolveSlotPricing(
        partStart.minutesOfDay,
        partEnd.minutesOfDay,
        weekday,
        pricingRules,
      );

      if (index === 0) {
        firstPricingType = pricing.pricingType;
      }

      const durationMinutes =
        (part.endAt.getTime() - part.startAt.getTime()) / 60_000;

      slotTotal += pricing.price * (durationMinutes / 60);
    }

    // price vẫn biểu diễn đơn giá theo giờ để tương thích giao diện cũ.
    const effectiveHourlyPrice =
      slotTotal / (SLOT_DURATION_MINUTES / 60);

    let status: SlotStatus = 'AVAILABLE';

    if (maintenanceMatch) {
      status = 'MAINTENANCE';
    } else if (bookingMatch) {
      status = 'BOOKED';
    } else if (isPast) {
      status = 'PAST';
    }

    slots.push({
      date: dateStr,
      startTime,
      endTime,
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
      status,
      price: Math.round(effectiveHourlyPrice * 100) / 100,
      pricingType: firstPricingType,
      isBooked: Boolean(bookingMatch),
      isMaintenance: Boolean(maintenanceMatch),
      maintenanceReason: maintenanceMatch?.reason,
    });
  }

  return {
    date: dateStr,
    weekday,
    isClosed: false,
    opensAt: DEFAULT_OPENS_AT,
    closesAt: DEFAULT_CLOSES_AT,
    availableCount: slots.filter(
      (slot) => slot.status === 'AVAILABLE',
    ).length,
    slots,
  };
}

/**
 * Gộp các slot 30 phút liên tiếp thành một khoảng đặt sân.
 * Giữ tên hourlySegments để tương thích với code cũ.
 */
export function mergeContiguousSlots(
  rawSlots: ReadonlyArray<TimeInterval>,
): {
  startAt: Date;
  endAt: Date;
  hourlySegments: ReadonlyArray<TimeInterval>;
} {
  if (rawSlots.length === 0) {
    throw new BadRequestException(
      'At least one time slot must be selected',
    );
  }

  if (rawSlots.length > MAX_CONSECUTIVE_SLOTS) {
    throw new BadRequestException(
      `Cannot book more than ${MAX_CONSECUTIVE_SLOTS} consecutive slots at once`,
    );
  }

  const sorted = [...rawSlots].sort(
    (a, b) => a.startAt.getTime() - b.startAt.getTime(),
  );

  for (let index = 0; index < sorted.length; index += 1) {
    const current = sorted[index];

    const durationMinutes =
      (current.endAt.getTime() - current.startAt.getTime()) / 60_000;

    if (durationMinutes !== SLOT_DURATION_MINUTES) {
      throw new BadRequestException(
        `Each slot must be exactly ${SLOT_DURATION_MINUTES} minutes`,
      );
    }

    if (index > 0) {
      const previous = sorted[index - 1];

      if (previous.endAt.getTime() !== current.startAt.getTime()) {
        throw new BadRequestException(
          'Selected time slots must be consecutive without gaps or duplicates',
        );
      }
    }
  }

  return {
    startAt: sorted[0].startAt,
    endAt: sorted[sorted.length - 1].endAt,
    hourlySegments: sorted,
  };
}

/**
 * Chia khoảng đặt liên tục thành các slot 30 phút.
 *
 * Cả giờ bắt đầu và kết thúc đều phải nằm trên mốc 00 hoặc 30 phút.
 * Không cho phép đặt xuyên qua ngày tiếp theo.
 */
export function splitIntervalIntoHourlySlots(
  startAt: Date,
  endAt: Date,
  offsetMinutes: number = VN_TIMEZONE_OFFSET_MINUTES,
): ReadonlyArray<TimeInterval> {
  if (
    Number.isNaN(startAt.getTime()) ||
    Number.isNaN(endAt.getTime()) ||
    startAt.getTime() >= endAt.getTime()
  ) {
    throw new BadRequestException(
      'End time must be strictly after start time',
    );
  }

  const totalMinutes =
    (endAt.getTime() - startAt.getTime()) / 60_000;

  if (totalMinutes % SLOT_DURATION_MINUTES !== 0) {
    throw new BadRequestException(
      `Booking duration must be a multiple of ${SLOT_DURATION_MINUTES} minutes`,
    );
  }

  const slotCount = totalMinutes / SLOT_DURATION_MINUTES;

  if (slotCount > MAX_CONSECUTIVE_SLOTS) {
    throw new BadRequestException(
      `Cannot book more than ${MAX_CONSECUTIVE_SLOTS} consecutive slots`,
    );
  }

  const startParts = extractLocalCalendarParts(
    startAt,
    offsetMinutes,
  );
  const endParts = extractLocalCalendarParts(endAt, offsetMinutes);

  if (startParts.date !== endParts.date) {
    throw new BadRequestException(
      'Booking cannot span across midnight',
    );
  }

  if (
    startParts.minutesOfDay % SLOT_DURATION_MINUTES !== 0 ||
    endParts.minutesOfDay % SLOT_DURATION_MINUTES !== 0
  ) {
    throw new BadRequestException(
      'Booking start and end times must align to 30-minute boundaries',
    );
  }

  const segments: TimeInterval[] = [];

  for (let index = 0; index < slotCount; index += 1) {
    const segmentStart = new Date(
      startAt.getTime() +
        index * SLOT_DURATION_MINUTES * 60_000,
    );

    const segmentEnd = new Date(
      segmentStart.getTime() + SLOT_DURATION_MINUTES * 60_000,
    );

    segments.push({
      startAt: segmentStart,
      endAt: segmentEnd,
    });
  }

  return segments;
}

/**
 * Tính tổng tiền theo từng khoảng giá.
 *
 * Giá mỗi khung là giá theo giờ, vì vậy tiền của từng phần được tính:
 * pricePerHour * số phút sử dụng / 60.
 *
 * openingHours được giữ tùy chọn để tương thích với service cũ,
 * nhưng không còn được dùng để từ chối booking.
 */
export function calculateBookingTotalPrice(params: {
  segments: ReadonlyArray<TimeInterval>;
  openingHours?: ReadonlyArray<OpeningHourWindow>;
  pricingRules: ReadonlyArray<PricingRuleWindow>;
  offsetMinutes?: number;
}): {
  totalPrice: number;
  breakdown: ReadonlyArray<{
    startAt: string;
    endAt: string;
    price: number;
    pricingType: PricingType;
  }>;
} {
  const {
    segments,
    pricingRules,
    offsetMinutes = VN_TIMEZONE_OFFSET_MINUTES,
  } = params;

  if (segments.length === 0) {
    throw new BadRequestException(
      'At least one booking segment is required',
    );
  }

  const breakdown: Array<{
    startAt: string;
    endAt: string;
    price: number;
    pricingType: PricingType;
  }> = [];

  for (const segment of segments) {
    if (
      Number.isNaN(segment.startAt.getTime()) ||
      Number.isNaN(segment.endAt.getTime()) ||
      segment.startAt.getTime() >= segment.endAt.getTime()
    ) {
      throw new BadRequestException(
        'Invalid booking segment',
      );
    }

    const pricingParts = splitIntervalByPricingRules(
      segment,
      pricingRules,
      offsetMinutes,
    );

    for (const part of pricingParts) {
      const startParts = extractLocalCalendarParts(
        part.startAt,
        offsetMinutes,
      );
      const endParts = extractLocalCalendarParts(
        part.endAt,
        offsetMinutes,
      );

      const pricing = resolveSlotPricing(
        startParts.minutesOfDay,
        endParts.minutesOfDay,
        startParts.weekday,
        pricingRules,
      );

      const durationMinutes =
        (part.endAt.getTime() - part.startAt.getTime()) / 60_000;

      const amount =
        pricing.price * (durationMinutes / 60);

      breakdown.push({
        startAt: part.startAt.toISOString(),
        endAt: part.endAt.toISOString(),
        price: Math.round(amount * 100) / 100,
        pricingType: pricing.pricingType,
      });
    }
  }

  const totalPrice = breakdown.reduce(
    (sum, item) => sum + item.price,
    0,
  );

  return {
    totalPrice: Math.round(totalPrice * 100) / 100,
    breakdown,
  };
}

/**
 * Nhận slots[] hoặc startAt/endAt và chuyển thành các slot 30 phút.
 * Giữ nguyên tên hàm để tương thích với BookingsService.
 */
export function resolveBookingSegmentsFromInput(input: {
  startAt?: string;
  endAt?: string;
  slots?: ReadonlyArray<{ startAt: string; endAt: string }>;
}): {
  startAt: Date;
  endAt: Date;
  segments: ReadonlyArray<TimeInterval>;
} {
  if (input.slots && input.slots.length > 0) {
    const intervals: TimeInterval[] = input.slots.map((slot) => {
      const startAt = new Date(slot.startAt);
      const endAt = new Date(slot.endAt);

      if (
        Number.isNaN(startAt.getTime()) ||
        Number.isNaN(endAt.getTime()) ||
        startAt.getTime() >= endAt.getTime()
      ) {
        throw new BadRequestException(
          'Each slot must have valid startAt < endAt',
        );
      }

      return { startAt, endAt };
    });

    const merged = mergeContiguousSlots(intervals);

    return {
      startAt: merged.startAt,
      endAt: merged.endAt,
      segments: merged.hourlySegments,
    };
  }

  if (input.startAt && input.endAt) {
    const startAt = new Date(input.startAt);
    const endAt = new Date(input.endAt);

    const segments = splitIntervalIntoHourlySlots(
      startAt,
      endAt,
    );

    return { startAt, endAt, segments };
  }

  throw new BadRequestException(
    'Provide either slots[] or both startAt and endAt',
  );
}

/**
 * Kiểm tra điều kiện hủy booking.
 */
export function assertCancellationAllowed(params: {
  status: BookingStatus;
  startAt: Date;
  actorRole: AppRole;
  now?: Date;
}): void {
  const {
    status,
    startAt,
    actorRole,
    now = new Date(),
  } = params;

  if (!ACTIVE_BLOCKING_BOOKING_STATUSES.includes(status)) {
    throw new BadRequestException(
      `Booking with status ${status} cannot be cancelled`,
    );
  }

  if (now.getTime() >= startAt.getTime()) {
    throw new BadRequestException(
      'Cannot cancel a booking that has already started or passed',
    );
  }

  if (actorRole === 'CUSTOMER') {
    const minLeadMs =
      CANCELLATION_DEADLINE_HOURS * 60 * 60 * 1000;

    if (startAt.getTime() - now.getTime() < minLeadMs) {
      throw new BadRequestException(
        `Customers must cancel at least ${CANCELLATION_DEADLINE_HOURS} hours before start time`,
      );
    }
  }
}

/**
 * Kiểm tra chuyển trạng thái booking.
 */
export function assertValidStatusTransition(params: {
  currentStatus: BookingStatus;
  nextStatus: BookingStatus;
  startAt: Date;
  endAt: Date;
  now?: Date;
}): void {
  const {
    currentStatus,
    nextStatus,
    startAt,
    endAt,
    now = new Date(),
  } = params;

  const allowed = BOOKING_STATUS_TRANSITIONS[currentStatus];

  if (!allowed.includes(nextStatus)) {
    throw new BadRequestException(
      `Cannot transition booking from ${currentStatus} to ${nextStatus}`,
    );
  }

  if (
    nextStatus === BookingStatus.COMPLETED &&
    now.getTime() < endAt.getTime()
  ) {
    throw new BadRequestException(
      'Cannot mark booking as COMPLETED before end time',
    );
  }

  if (
    nextStatus === BookingStatus.CANCELLED &&
    now.getTime() >= startAt.getTime()
  ) {
    throw new BadRequestException(
      'Cannot cancel a booking that has already started',
    );
  }
}
