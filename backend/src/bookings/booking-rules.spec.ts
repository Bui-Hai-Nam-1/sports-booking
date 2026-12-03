
import { BadRequestException } from '@nestjs/common';
import { BookingStatus, PricingType } from '@prisma/client';
import {
  assertCancellationAllowed,
  assertValidStatusTransition,
  buildDateTimeFromLocal,
  buildDayAvailabilityRow,
  calculateBookingTotalPrice,
  extractLocalCalendarParts,
  mergeContiguousSlots,
  resolveSlotPricing,
  splitIntervalIntoHourlySlots,
} from './booking-rules';
import type { PricingRuleWindow } from './booking.types';

describe('booking-rules availability and pricing', () => {
  const sampleDate = '2099-06-15';

  const pricingRules: PricingRuleWindow[] = [
    {
      type: PricingType.STANDARD,
      pricePerHour: 120000,
      weekday: null,
      startsAt: '08:00',
      endsAt: '10:00',
    },
    {
      type: PricingType.STANDARD,
      pricePerHour: 200000,
      weekday: null,
      startsAt: '10:00',
      endsAt: '11:00',
    },
    {
      type: PricingType.STANDARD,
      pricePerHour: 250000,
      weekday: null,
      startsAt: '11:00',
      endsAt: '12:00',
    },
  ];

  it('builds 30-minute slots and marks booked, maintenance, past, and available states', () => {
    const now = buildDateTimeFromLocal(sampleDate, '08:30');

    const row = buildDayAvailabilityRow({
      dateStr: sampleDate,
      pricingRules,
      maintenanceBlocks: [
        {
          id: 'm-1',
          startAt: buildDateTimeFromLocal(sampleDate, '09:00'),
          endAt: buildDateTimeFromLocal(sampleDate, '10:00'),
          reason: 'Thay luoi san',
        },
      ],
      bookings: [
        {
          id: 'b-1',
          startAt: buildDateTimeFromLocal(sampleDate, '10:00'),
          endAt: buildDateTimeFromLocal(sampleDate, '11:00'),
          status: BookingStatus.CONFIRMED,
        },
        {
          id: 'b-cancelled',
          startAt: buildDateTimeFromLocal(sampleDate, '11:00'),
          endAt: buildDateTimeFromLocal(sampleDate, '12:00'),
          status: BookingStatus.CANCELLED,
        },
      ],
      now,
    });

    expect(row.isClosed).toBe(false);
    expect(row.slots).toHaveLength(32);

    const slotAt = (time: string) =>
      row.slots.find((slot) => slot.startTime === time);

    expect(slotAt('08:00')?.status).toBe('PAST');
    expect(slotAt('09:00')?.status).toBe('MAINTENANCE');
    expect(slotAt('09:30')?.status).toBe('MAINTENANCE');
    expect(slotAt('10:00')?.status).toBe('BOOKED');
    expect(slotAt('10:30')?.status).toBe('BOOKED');
    expect(slotAt('11:00')?.status).toBe('AVAILABLE');
    expect(slotAt('11:30')?.status).toBe('AVAILABLE');
    expect(slotAt('09:00')?.maintenanceReason).toBe('Thay luoi san');
  });

  it('does not use legacy openingHours to close a day', () => {
    const row = buildDayAvailabilityRow({
      dateStr: sampleDate,
      openingHours: [
        {
          weekday: 1,
          opensAt: '08:00',
          closesAt: '20:00',
          isClosed: true,
        },
      ],
      pricingRules: [],
      maintenanceBlocks: [],
      bookings: [],
    });

    expect(row.isClosed).toBe(false);
    expect(row.slots).toHaveLength(32);
    expect(row.availableCount).toBe(32);
  });

  it('uses the same STANDARD pricing regardless of weekday', () => {
    const rules: PricingRuleWindow[] = [
      {
        type: PricingType.STANDARD,
        pricePerHour: 100000,
        weekday: null,
        startsAt: '06:00',
        endsAt: '10:00',
      },
    ];

    expect(resolveSlotPricing(9 * 60, 10 * 60, 2, rules)).toEqual({
      price: 100000,
      pricingType: PricingType.STANDARD,
    });

    expect(resolveSlotPricing(9 * 60, 10 * 60, 6, rules)).toEqual({
      price: 100000,
      pricingType: PricingType.STANDARD,
    });
  });

  it('merges contiguous 30-minute slots and rejects gaps or invalid durations', () => {
    const s1 = {
      startAt: buildDateTimeFromLocal(sampleDate, '08:00'),
      endAt: buildDateTimeFromLocal(sampleDate, '08:30'),
    };

    const s2 = {
      startAt: buildDateTimeFromLocal(sampleDate, '08:30'),
      endAt: buildDateTimeFromLocal(sampleDate, '09:00'),
    };

    const gapSlot = {
      startAt: buildDateTimeFromLocal(sampleDate, '10:00'),
      endAt: buildDateTimeFromLocal(sampleDate, '10:30'),
    };

    const merged = mergeContiguousSlots([s2, s1]);

    expect(merged.startAt.getTime()).toBe(s1.startAt.getTime());
    expect(merged.endAt.getTime()).toBe(s2.endAt.getTime());
    expect(merged.hourlySegments).toHaveLength(2);

    expect(() => mergeContiguousSlots([s1, gapSlot])).toThrow(
      BadRequestException,
    );

    expect(() => mergeContiguousSlots([])).toThrow(BadRequestException);

    expect(() =>
      mergeContiguousSlots([
        {
          startAt: buildDateTimeFromLocal(sampleDate, '08:00'),
          endAt: buildDateTimeFromLocal(sampleDate, '08:45'),
        },
      ]),
    ).toThrow(BadRequestException);
  });

  it('splits continuous intervals into 30-minute segments and calculates pricing by time range', () => {
    const startAt = buildDateTimeFromLocal(sampleDate, '09:00');
    const endAt = buildDateTimeFromLocal(sampleDate, '12:00');

    const segments = splitIntervalIntoHourlySlots(startAt, endAt);

    expect(segments).toHaveLength(6);

    const total = calculateBookingTotalPrice({
      segments,
      pricingRules,
    });

    expect(total.totalPrice).toBe(570000);
  });
});

describe('booking-rules cancellation and status transitions', () => {
  const matchStart = new Date('2099-06-15T10:00:00.000Z');

  it('enforces 2-hour cancellation lead time for customers', () => {
    const threeHoursBefore = new Date(matchStart.getTime() - 3 * 3600_000);
    const oneHourBefore = new Date(matchStart.getTime() - 1 * 3600_000);

    expect(() =>
      assertCancellationAllowed({
        status: BookingStatus.PENDING,
        startAt: matchStart,
        actorRole: 'CUSTOMER',
        now: threeHoursBefore,
      }),
    ).not.toThrow();

    expect(() =>
      assertCancellationAllowed({
        status: BookingStatus.CONFIRMED,
        startAt: matchStart,
        actorRole: 'CUSTOMER',
        now: oneHourBefore,
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      assertCancellationAllowed({
        status: BookingStatus.CONFIRMED,
        startAt: matchStart,
        actorRole: 'OWNER',
        now: oneHourBefore,
      }),
    ).not.toThrow();
  });

  it('rejects cancelling completed, rejected, or already started bookings', () => {
    expect(() =>
      assertCancellationAllowed({
        status: BookingStatus.COMPLETED,
        startAt: matchStart,
        actorRole: 'ADMIN',
        now: new Date(matchStart.getTime() - 5 * 3600_000),
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      assertCancellationAllowed({
        status: BookingStatus.CONFIRMED,
        startAt: matchStart,
        actorRole: 'OWNER',
        now: new Date(matchStart.getTime() + 1000),
      }),
    ).toThrow(BadRequestException);
  });

  it('enforces valid booking status state-machine transitions', () => {
    const beforeStart = new Date(matchStart.getTime() - 3600_000);
    const beforeEnd = new Date(matchStart.getTime() + 30 * 60_000);
    const afterEnd = new Date(matchStart.getTime() + 90 * 60_000);

    expect(() =>
      assertValidStatusTransition({
        currentStatus: BookingStatus.PENDING,
        nextStatus: BookingStatus.CONFIRMED,
        startAt: matchStart,
        endAt: new Date(matchStart.getTime() + 3600_000),
        now: beforeStart,
      }),
    ).not.toThrow();

    expect(() =>
      assertValidStatusTransition({
        currentStatus: BookingStatus.CONFIRMED,
        nextStatus: BookingStatus.COMPLETED,
        startAt: matchStart,
        endAt: new Date(matchStart.getTime() + 3600_000),
        now: beforeStart,
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      assertValidStatusTransition({
        currentStatus: BookingStatus.CONFIRMED,
        nextStatus: BookingStatus.COMPLETED,
        startAt: matchStart,
        endAt: new Date(matchStart.getTime() + 3600_000),
        now: beforeEnd,
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      assertValidStatusTransition({
        currentStatus: BookingStatus.CONFIRMED,
        nextStatus: BookingStatus.COMPLETED,
        startAt: matchStart,
        endAt: new Date(matchStart.getTime() + 3600_000),
        now: afterEnd,
      }),
    ).not.toThrow();

    expect(() =>
      assertValidStatusTransition({
        currentStatus: BookingStatus.CANCELLED,
        nextStatus: BookingStatus.CONFIRMED,
        startAt: matchStart,
        endAt: new Date(matchStart.getTime() + 3600_000),
        now: beforeStart,
      }),
    ).toThrow(BadRequestException);
  });
});
