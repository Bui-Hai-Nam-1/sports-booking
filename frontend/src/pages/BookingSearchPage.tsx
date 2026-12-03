
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Link } from 'react-router-dom';
import './BookingSearchPage.css';

import {
  AvailabilityMatrixGrid,
  AvailabilityMatrixHeader,
  AvailabilityMatrixLegend,
  AvailabilityMatrixRoot,
  AvailabilityMatrixRow,
  AvailabilityMatrixSummary,
} from '../components/booking/AvailabilityMatrix';

import { formatVnd } from '../components/booking/availability-matrix-context';

import {
  clearSlotSelection,
  resetSearchFilters,
  selectCourt,
  selectVenue,
  setGridMode,
  setSearchFilters,
} from '../features/booking/bookingSlice';

import { useBookingAction } from '../hooks/useBookingAction';
import { useBookingQuery } from '../hooks/useBookingQuery';

import {
  checkBookingAvailability,
  createBooking,
  mockBookingPayment,
  getCourtAvailabilityGrid,
  getVenueAvailabilityGrid,
  searchAvailableVenues,
} from '../lib/bookingApi';

import { useAppDispatch, useAppSelector } from '../store/hooks';

import {
  areSlotsContiguous,
  type AvailabilitySlot,
  type BookingAvailabilityResult,
  type BookingCreationResult,
  type BookingOrderRecord,
  type BookingRecord,
  type CourtBookingSelection,
} from '../types/booking';

const SPORT_OPTIONS = [
  '',
  'Bóng đá',
  'Cầu lông',
  'Tennis',
  'Pickleball',
  'Bóng rổ',
] as const;

const HOUR_OPTIONS = Array.from({ length: 19 }, (_, idx) => {
  const hour = String(idx + 5).padStart(2, '0');
  return `${hour}:00`;
});

const WEEKDAY_LABELS = [
  'Chủ nhật',
  'Thứ 2',
  'Thứ 3',
  'Thứ 4',
  'Thứ 5',
  'Thứ 6',
  'Thứ 7',
] as const;

type CourtSelectionMap = Record<string, AvailabilitySlot[]>;

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');

  return `${y}-${m}-${d}`;
}

function isBookingOrder(
  result: BookingCreationResult,
): result is BookingOrderRecord {
  return 'bookings' in result;
}

function getSortedSlots(
  slots: ReadonlyArray<AvailabilitySlot>,
): AvailabilitySlot[] {
  return [...slots].sort(
    (a, b) =>
      new Date(a.startAt).getTime() -
      new Date(b.startAt).getTime(),
  );
}

function getSelectionTotal(
  selections: CourtSelectionMap,
): number {
  return Object.values(selections)
    .flat()
    .reduce((total, slot) => total + slot.price, 0);
}

function getSelectedCount(
  selections: CourtSelectionMap,
): number {
  return Object.values(selections).reduce(
    (total, slots) => total + slots.length,
    0,
  );
}

function buildCourtPayload(
  selections: CourtSelectionMap,
  courtIds?: ReadonlyArray<string>,
): CourtBookingSelection[] {
  const allowedIds = courtIds
    ? new Set(courtIds)
    : null;

  return Object.entries(selections)
    .filter(
      ([courtId, slots]) =>
        slots.length > 0 &&
        (!allowedIds || allowedIds.has(courtId)),
    )
    .map(([courtId, slots]) => ({
      courtId,
      slots: getSortedSlots(slots).map((slot) => ({
        startAt: slot.startAt,
        endAt: slot.endAt,
      })),
    }));
}

function getResultTotal(
  result: BookingCreationResult,
): number {
  if (isBookingOrder(result)) {
    return Number(result.totalPrice);
  }

  return Number(result.totalPrice);
}

function getAvailabilityTotal(
  result: BookingAvailabilityResult,
): number {
  return result.totalPrice;
}

export function BookingSearchPage() {
  const dispatch = useAppDispatch();

  const {
    filters,
    selectedVenueId,
    selectedCourtId,
    gridMode,
  } = useAppSelector((state) => state.booking);

  const { accessToken, user } = useAppSelector(
    (state) => state.auth,
  );

  const isAuthenticated = Boolean(accessToken && user);
  const isCustomer =
    isAuthenticated && user?.role === 'CUSTOMER';

  const [notes, setNotes] = useState('');

  const [selections, setSelections] =
    useState<CourtSelectionMap>({});

  const [selectionNotice, setSelectionNotice] =
    useState<string | null>(null);

  const [checkResult, setCheckResult] =
    useState<BookingAvailabilityResult | null>(null);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState<string | null>(null);
  const [paymentNow, setPaymentNow] = useState(Date.now());
  const [createdBooking, setCreatedBooking] =
    useState<BookingCreationResult | null>(null);

  const [conflictAlert, setConflictAlert] =
    useState<string | null>(null);

  const isInvalidTimeRange = Boolean(
    filters.startTime &&
      filters.endTime &&
      filters.endTime <= filters.startTime,
  );

  const searchParams = useMemo(
    () => ({
      sportType: filters.sportType || undefined,
      area: filters.area || undefined,
      date: filters.date || getTodayIso(),
      startTime: filters.startTime || undefined,
      endTime: filters.endTime || undefined,
      page: 1,
      limit: 12,
    }),
    [filters],
  );

  const searchQuery = useBookingQuery(
    searchAvailableVenues,
    searchParams,
    {
      enabled: !isInvalidTimeRange,
      debounceMs: 250,
    },
  );

  const venues = useMemo(
    () => searchQuery.data?.items ?? [],
    [searchQuery.data],
  );

  useEffect(() => {
    if (venues.length === 0) {
      return;
    }

    const currentVenueStillPresent = venues.some(
      (venue) => venue.id === selectedVenueId,
    );

    if (!currentVenueStillPresent) {
      const firstVenue = venues[0];

      dispatch(selectVenue(firstVenue.id));
      dispatch(selectCourt(firstVenue.courts[0]?.id ?? null));
    }
  }, [dispatch, selectedVenueId, venues]);
  const activeVenue = useMemo(
    () =>
      venues.find((venue) => venue.id === selectedVenueId) ??
      null,
    [selectedVenueId, venues],
  );

  const venueGridParams = useMemo(
    () => ({
      venueId: activeVenue?.id ?? '',
      date: filters.date || getTodayIso(),
    }),
    [activeVenue?.id, filters.date],
  );

  const fetchVenueGrid = useCallback(
    (params: { venueId: string; date: string }) =>
      getVenueAvailabilityGrid(params.venueId, {
        date: params.date,
      }),
    [],
  );

  const venueGridQuery = useBookingQuery(
    fetchVenueGrid,
    venueGridParams,
    {
      enabled:
        gridMode === 'venue' &&
        Boolean(activeVenue?.id),
      debounceMs: 100,
    },
  );

  const courtGridParams = useMemo(
    () => ({
      courtId: selectedCourtId ?? '',
      date: filters.date || getTodayIso(),
      days: 7,
    }),
    [filters.date, selectedCourtId],
  );

  const fetchCourtGrid = useCallback(
    (params: {
      courtId: string;
      date: string;
      days: number;
    }) =>
      getCourtAvailabilityGrid(params.courtId, {
        date: params.date,
        days: params.days,
      }),
    [],
  );

  const courtGridQuery = useBookingQuery(
    fetchCourtGrid,
    courtGridParams,
    {
      enabled:
        gridMode === 'court' &&
        Boolean(selectedCourtId),
      debounceMs: 100,
    },
  );

  const checkAction = useBookingAction(
    checkBookingAvailability,
  );

  const bookAction = useBookingAction(createBooking);

  const venueCourtIds = useMemo(
    () => activeVenue?.courts.map((court) => court.id) ?? [],
    [activeVenue],
  );
  console.log(
  'COURT IDS:',
  activeVenue?.courts.map((court) => ({
    id: court.id,
    name: court.name,
  })),
);

console.log(
  'MATRIX ROW KEYS:',
  venueGridQuery.data?.matrix.rows.map((row) => ({
    key: row.key,
    label: row.label,
  })),
);

console.log('SELECTIONS:', selections);
  const activeSelections = useMemo(() => {
    if (gridMode === 'court') {
      if (!selectedCourtId) {
        return {};
      }

      const slots = selections[selectedCourtId] ?? [];

      return slots.length > 0
        ? { [selectedCourtId]: slots }
        : {};
    }

    return Object.fromEntries(
      Object.entries(selections).filter(
        ([courtId, slots]) =>
          venueCourtIds.includes(courtId) &&
          slots.length > 0,
      ),
    ) as CourtSelectionMap;
  }, [
    gridMode,
    selectedCourtId,
    selections,
    venueCourtIds,
  ]);

  const selectedSlots = useMemo(
    () =>
      Object.values(activeSelections)
        .flat()
        .sort(
          (a, b) =>
            new Date(a.startAt).getTime() -
            new Date(b.startAt).getTime(),
        ),
    [activeSelections],
  );

  const selectedCourtCount =
    Object.keys(activeSelections).length;

  const selectedSlotCount =
    getSelectedCount(activeSelections);

  const totalPrice =
    getSelectionTotal(activeSelections);

  const hasValidSelection =
    selectedCourtCount > 0 &&
    selectedSlotCount > 0 &&
    Object.values(activeSelections).every(
      (slots) => areSlotsContiguous(slots),
    );

  const canCheckAvailability =
    hasValidSelection &&
    !checkAction.pending &&
    !bookAction.pending;

  const canSubmitBooking =
    isCustomer &&
    hasValidSelection &&
    !bookAction.pending;

  const clearSelections = useCallback(() => {
    setSelections({});
    setSelectionNotice(null);
    setCheckResult(null);
    setConflictAlert(null);
    setCreatedBooking(null);
    dispatch(clearSlotSelection());
  }, [dispatch]);

  const handleToggleVenueCourtSlot = useCallback(
    (courtId: string, slot: AvailabilitySlot) => {
      if (slot.status !== 'AVAILABLE') {
        return;
      }

      setCheckResult(null);
      setConflictAlert(null);
      setCreatedBooking(null);
      setSelectionNotice(null);

      setSelections((previous) => {
        const currentSlots = previous[courtId] ?? [];

        const alreadySelected = currentSlots.some(
          (item) => item.startAt === slot.startAt,
        );

        let nextSlots: AvailabilitySlot[];

        if (alreadySelected) {
          nextSlots = currentSlots.filter(
            (item) => item.startAt !== slot.startAt,
          );
        } else {
          if (currentSlots.length >= 12) {
            setSelectionNotice(
              'Mỗi sân chỉ được chọn tối đa 12 khung giờ liên tiếp.',
            );

            return previous;
          }

          nextSlots = [...currentSlots, slot];
        }

        nextSlots = getSortedSlots(nextSlots);

        if (nextSlots.length > 0) {
          const sameDate = nextSlots.every(
            (item) => item.date === nextSlots[0].date,
          );

          if (!sameDate || !areSlotsContiguous(nextSlots)) {
            setSelectionNotice(
              'Các khung giờ của cùng một sân phải liên tiếp và thuộc cùng một ngày.',
            );

            return previous;
          }
        }

        const updated = { ...previous };

        if (nextSlots.length === 0) {
          delete updated[courtId];
        } else {
          updated[courtId] = nextSlots;
        }

        return updated;
      });
    },
    [],
  );

  const handleToggleCourtDaySlot = useCallback(
    (slot: AvailabilitySlot) => {
      if (!selectedCourtId || slot.status !== 'AVAILABLE') {
        return;
      }

      setCheckResult(null);
      setConflictAlert(null);
      setCreatedBooking(null);
      setSelectionNotice(null);

      setSelections((previous) => {
        const currentSlots =
          previous[selectedCourtId] ?? [];

        const alreadySelected = currentSlots.some(
          (item) => item.startAt === slot.startAt,
        );

        let nextSlots: AvailabilitySlot[];

        if (alreadySelected) {
          nextSlots = currentSlots.filter(
            (item) => item.startAt !== slot.startAt,
          );
        } else {
          if (currentSlots.length >= 12) {
            setSelectionNotice(
              'Bạn chỉ được chọn tối đa 12 khung giờ liên tiếp cho một sân.',
            );

            return previous;
          }

          nextSlots = [...currentSlots, slot];
        }

        nextSlots = getSortedSlots(nextSlots);

        if (
          nextSlots.length > 0 &&
          (!nextSlots.every(
            (item) => item.date === nextSlots[0].date,
          ) ||
            !areSlotsContiguous(nextSlots))
        ) {
          setSelectionNotice(
            'Các khung giờ phải liên tiếp nhau và thuộc cùng một ngày.',
          );

          return previous;
        }

        const updated = { ...previous };

        if (nextSlots.length === 0) {
          delete updated[selectedCourtId];
        } else {
          updated[selectedCourtId] = nextSlots;
        }

        return updated;
      });
    },
    [selectedCourtId],
  );

  const refreshAllGrids = useCallback(async () => {
    await Promise.all([
      searchQuery.refetch(),

      activeVenue?.id
        ? venueGridQuery.refetch()
        : Promise.resolve(),

      selectedCourtId
        ? courtGridQuery.refetch()
        : Promise.resolve(),
    ]);
  }, [
    activeVenue?.id,
    courtGridQuery,
    searchQuery,
    selectedCourtId,
    venueGridQuery,
  ]);

  const getCurrentPayload = useCallback(() => {
    const courts = buildCourtPayload(
      activeSelections,
      Object.keys(activeSelections),
    );

    if (courts.length === 0) {
      return null;
    }

    if (courts.length === 1) {
      return {
        courtId: courts[0].courtId,
        slots: courts[0].slots,
      };
    }

    return { courts };
  }, [activeSelections]);

  const handleCheckAvailability = async () => {
    const payload = getCurrentPayload();

    if (!payload || !hasValidSelection) {
      setConflictAlert(
        'Vui lòng chọn ít nhất một sân và các khung giờ liên tiếp.',
      );

      return;
    }

    setConflictAlert(null);
    setCheckResult(null);

    const result = await checkAction.execute(payload);

    if (result) {
      setCheckResult(result);

      if (!result.available) {
        setConflictAlert(
          result.reason ??
            'Một hoặc nhiều khung giờ không còn trống.',
        );

        await refreshAllGrids();
      }
    }
  };

  const handleSubmitBooking = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    if (!isCustomer) {
      setConflictAlert(
        isAuthenticated
          ? 'Chỉ tài khoản khách hàng mới được đặt sân.'
          : 'Bạn cần đăng nhập tài khoản khách hàng để đặt sân.',
      );

      return;
    }

    const payload = getCurrentPayload();

    if (!payload || !hasValidSelection) {
      setConflictAlert(
        'Vui lòng chọn sân và các khung giờ liên tiếp trước khi đặt.',
      );

      return;
    }

    setConflictAlert(null);
    setCheckResult(null);

    try {
      const result = await bookAction.execute({
        ...payload,
        notes: notes.trim() || undefined,
      });

      if (result) {
  setNotes('');
  clearSelections();

  setPaymentMessage(null);
  setPaymentNow(Date.now());

  setCreatedBooking(result);

  await refreshAllGrids();
}
    } catch {
      if (bookAction.statusCode === 409) {
        setConflictAlert(
          'Một hoặc nhiều khung giờ vừa được người khác đặt hoặc sân đã chuyển sang bảo trì. Lịch đã được tải lại.',
        );

        clearSelections();
        await refreshAllGrids();
      }
    }
  };

  const currentMatrixColumns =
    gridMode === 'court'
      ? courtGridQuery.data?.matrix.columns ?? []
      : venueGridQuery.data?.matrix.columns ?? [];
  const createdBookings: ReadonlyArray<BookingRecord> =
  createdBooking
    ? isBookingOrder(createdBooking)
      ? createdBooking.bookings
      : [createdBooking]
    : [];

const firstBooking = createdBookings[0];

const appBaseUrl =
  import.meta.env.VITE_PUBLIC_APP_URL || window.location.origin;

const qrPaymentValue = firstBooking
  ? `${appBaseUrl}/payment/${firstBooking.id}`
  : '';
  const paymentExpiry = createdBookings[0]?.expiresAt
  ? new Date(createdBookings[0].expiresAt).getTime()
  : null;

const remainingSeconds =
  paymentExpiry !== null
    ? Math.max(0, Math.floor((paymentExpiry - paymentNow) / 1000))
    : 0;
const formatCountdown = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;

  return `${String(minutes).padStart(2, '0')}:${String(
    remaining,
  ).padStart(2, '0')}`;
};
const isPaymentExpired =
  Boolean(createdBooking) &&
  paymentExpiry !== null &&
  remainingSeconds <= 0;

const isPaymentPending =
  createdBookings.length > 0 &&
  createdBookings.every((booking) => booking.status === 'PENDING');
  useEffect(() => {
  if (!createdBooking || !isPaymentPending) {
    return;
  }

  const timer = window.setInterval(() => {
    setPaymentNow(Date.now());
  }, 1000);

  return () => window.clearInterval(timer);
}, [createdBooking, isPaymentPending]);
const handleMockPayment = async (success: boolean) => {
  const firstBooking = createdBookings[0];

  if (!firstBooking) {
    return;
  }

  if (
    !firstBooking.expiresAt ||
    new Date(firstBooking.expiresAt).getTime() <= Date.now()
  ) {
    setPaymentMessage(
      'Đơn đã hết thời gian giữ sân. Vui lòng đặt lại.',
    );

    await refreshAllGrids();
    return;
  }

  setPaymentLoading(true);
  setPaymentMessage(null);

  try {
    const result = await mockBookingPayment(
      firstBooking.id,
      success,
    );

    if (result.success) {
      setCreatedBooking((previous) => {
        if (!previous) return previous;

        if (isBookingOrder(previous)) {
          return {
            ...previous,
            bookings: previous.bookings.map((booking) => ({
              ...booking,
              status: 'CONFIRMED',
            })),
          };
        }

        return {
          ...previous,
          status: 'CONFIRMED',
        };
      });

      setPaymentMessage(
        result.message || 'Thanh toán mô phỏng thành công!',
      );

      await refreshAllGrids();
    } else {
      setPaymentMessage(
        result.message || 'Thanh toán thất bại. Bạn có thể thử lại.',
      );
    }
  } catch (error) {
    const message =
      typeof error === 'object' &&
      error !== null &&
      'response' in error
        ? (
            error as {
              response?: {
                data?: { message?: string | string[] };
              };
            }
          ).response?.data?.message
        : undefined;

    setPaymentMessage(
      Array.isArray(message)
        ? message.join(', ')
        : message || 'Không thể xử lý thanh toán. Vui lòng thử lại.',
    );

    await refreshAllGrids();
  } finally {
    setPaymentLoading(false);
  }
};
  return (
    <div className="booking-page">
      <header className="booking-hero">
        <div>
          <p className="eyebrow">
            MODULE ĐẶT LỊCH & LỊCH TRỐNG
          </p>

          <h1>Tìm sân & Đặt khung giờ trực tuyến</h1>

          <p className="hero-sub">
            Chọn một hoặc nhiều sân con, sau đó chọn các khung giờ
            liên tiếp cho từng sân để tạo một đơn đặt chung.
          </p>
        </div>

        <Link className="btn btn-outline" to="/my/bookings">
          Đơn đặt của tôi
        </Link>
      </header>

      <section
        className="panel filter-panel"
        aria-label="Bộ lọc tìm sân"
      >
        <div className="filter-grid">
          <label className="field">
            <span>Môn thể thao</span>

            <select
              value={filters.sportType}
              onChange={(event) =>
                dispatch(
                  setSearchFilters({
                    sportType: event.target.value,
                  }),
                )
              }
            >
              {SPORT_OPTIONS.map((sport) => (
                <option
                  key={sport || 'all'}
                  value={sport}
                >
                  {sport || 'Tất cả môn'}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Khu vực / Tên cụm sân</span>

            <input
              type="text"
              placeholder="Ví dụ: Cầu Giấy, Quận 7..."
              value={filters.area}
              onChange={(event) =>
                dispatch(
                  setSearchFilters({
                    area: event.target.value,
                  }),
                )
              }
            />
          </label>

          <label className="field">
            <span>Ngày đặt</span>

            <input
              type="date"
              min={getTodayIso()}
              value={filters.date}
              onChange={(event) => {
                dispatch(
                  setSearchFilters({
                    date: event.target.value,
                  }),
                );

                clearSelections();
              }}
            />
          </label>

          <label className="field">
            <span>Từ giờ (tùy chọn)</span>

            <select
              value={filters.startTime}
              onChange={(event) =>
                dispatch(
                  setSearchFilters({
                    startTime: event.target.value,
                  }),
                )
              }
            >
              <option value="">Bất kỳ</option>

              {HOUR_OPTIONS.map((time) => (
                <option key={time} value={time}>
                  {time}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Đến giờ (tùy chọn)</span>

            <select
              value={filters.endTime}
              onChange={(event) =>
                dispatch(
                  setSearchFilters({
                    endTime: event.target.value,
                  }),
                )
              }
            >
              <option value="">Bất kỳ</option>

              {HOUR_OPTIONS.map((time) => (
                <option key={time} value={time}>
                  {time}
                </option>
              ))}
            </select>
          </label>

          <div className="filter-actions">
            <button
              type="button"
              className="btn btn-muted"
              onClick={() => {
                dispatch(resetSearchFilters());
                clearSelections();
              }}
            >
              Đặt lại
            </button>
          </div>
        </div>
      </section>

      {isInvalidTimeRange && (
        <div className="alert alert-error" role="alert">
          Giờ kết thúc phải sau giờ bắt đầu.
        </div>
      )}

      {searchQuery.error && (
        <div className="alert alert-error" role="alert">
          {searchQuery.error}
        </div>
      )}

      <div className="booking-workspace">
        <aside
          className="venue-sidebar"
          aria-label="Danh sách cụm sân"
        >
          <div className="sidebar-head">
            <h2>
              Cụm sân phù hợp (
              {searchQuery.data?.meta.total ?? 0})
            </h2>

            {searchQuery.loading && (
              <span className="muted-tag">
                Đang tìm...
              </span>
            )}
          </div>

          {!searchQuery.loading &&
            !isInvalidTimeRange &&
            venues.length === 0 && (
              <div className="panel empty-box">
                <p>
                  Chưa tìm thấy sân phù hợp với bộ lọc hiện tại.
                </p>
              </div>
            )}

          <div className="venue-list">
            {venues.map((venue) => {
              const isActive =
                venue.id === activeVenue?.id;

              return (
                <article
                  key={venue.id}
                  className={`venue-card ${
                    isActive ? 'is-active' : ''
                  }`}
                >
                  <button
                    type="button"
                    className="venue-select-btn"
                    onClick={() => {
                      dispatch(selectVenue(venue.id));

                      dispatch(
                        selectCourt(
                          venue.courts[0]?.id ?? null,
                        ),
                      );

                      dispatch(setGridMode('venue'));

                      clearSelections();
                    }}
                  >
                    <div className="venue-card-title">
                      <strong>{venue.name}</strong>

                      <span className="hours-pill">
                        {venue.isClosed
                          ? 'Đóng cửa'
                          : `${
                              venue.opensAt ?? '06:00'
                            } – ${
                              venue.closesAt ?? '22:00'
                            }`}
                      </span>
                    </div>

                    <p className="venue-address">
                      {venue.address}
                    </p>

                    <div className="sport-tags">
                      {venue.courts.map((court) => (
                        <span
                          key={court.id}
                          className="sport-tag"
                        >
                          {court.name} ·{' '}
                          {court.availableSlotCount} giờ trống
                          {court.requestedWindowPrice !== null
                            ? ` (${formatVnd(
                                court.requestedWindowPrice,
                              )})`
                            : ''}
                        </span>
                      ))}
                    </div>
                  </button>

                  {isActive &&
                    venue.courts.length > 0 && (
                      <div className="court-quick-actions">
                        {venue.courts.map((court) => (
                          <button
                            key={court.id}
                            type="button"
                            className={`mini-chip ${
                              gridMode === 'court' &&
                              selectedCourtId === court.id
                                ? 'is-active'
                                : ''
                            }`}
                            onClick={() => {
                              dispatch(selectCourt(court.id));
                              dispatch(setGridMode('court'));
                              clearSelections();
                            }}
                          >
                            Lịch 7 ngày: {court.name}
                          </button>
                        ))}
                      </div>
                    )}
                </article>
              );
            })}
          </div>
        </aside>

        <section className="matrix-column">
          {createdBooking && (
  <div className="panel booking-payment-panel" role="status">
    <h3>
      {createdBookings.every(
        (booking) => booking.status === 'CONFIRMED',
      )
        ? 'Thanh toán thành công!'
        : 'Đơn đặt sân đang chờ thanh toán'}
    </h3>

    <p>
      Mã đơn: <code>{createdBooking.id}</code>
    </p>

    <p>
      Tổng tiền:{' '}
      <strong>
        {formatVnd(getResultTotal(createdBooking))}
      </strong>
    </p>

    {isBookingOrder(createdBooking) && (
      <p>
        Số lượt sân: {createdBooking.bookings.length}
      </p>
    )}

    <div className="booking-created-list">
      {createdBookings.map((booking) => (
        <p key={booking.id}>
          {booking.court.name} —{' '}
          {formatVnd(booking.totalPrice)} ·
          {' '}Trạng thái: <strong>{booking.status}</strong>
          {' '}·{' '}
          <Link to={`/my/bookings/${booking.id}`}>
            Xem lượt đặt
          </Link>
        </p>
      ))}
    </div>
{isPaymentPending && (
  <div className="qr-payment-section">
    <h4>Thanh toán QR mô phỏng</h4>

    <p>
      Quét mã QR minh họa để xem thông tin thanh toán
    </p>

    <div className="qr-code-wrapper">
      <QRCodeSVG
        value={qrPaymentValue}
        size={220}
        level="H"
        includeMargin
      />
    </div>

    <div className="qr-payment-info">
      <p>
        Mã đơn: <strong>{createdBooking.id}</strong>
      </p>

      <p>
        Số tiền:
        <strong>
          {formatVnd(getResultTotal(createdBooking))}
        </strong>
      </p>

      <p>
        Thời gian còn lại:
        <strong>{formatCountdown(remainingSeconds)}</strong>
      </p>
    </div>

    {isPaymentExpired ? (
      <p className="alert alert-error">
        Đơn đã hết thời gian giữ sân. Vui lòng đặt lại.
      </p>
    ) : (
      <div className="confirm-buttons">
        <button
          type="button"
          className="btn btn-primary"
          disabled={paymentLoading || isPaymentExpired || !paymentExpiry}
          onClick={() => void handleMockPayment(true)}
        >
          {paymentLoading
            ? 'Đang xử lý...'
            : 'Mô phỏng đã thanh toán'}
        </button>

        <button
          type="button"
          className="btn btn-outline"
          disabled={paymentLoading || isPaymentExpired || !paymentExpiry}
          onClick={() => void handleMockPayment(false)}
        >
          Mô phỏng thanh toán thất bại
        </button>
      </div>
    )}
  </div>
)}


    {paymentMessage && (
      <p
        className={
          createdBookings.every(
            (booking) => booking.status === 'CONFIRMED',
          )
            ? 'check-ok'
            : 'alert alert-error'
        }
      >
        {paymentMessage}
      </p>
    )}

    <p className="auth-hint">
      Đây là chức năng thanh toán mô phỏng, không phát sinh
      giao dịch hoặc chuyển tiền thật.
    </p>
  </div>
)}

          {(conflictAlert ||
            bookAction.error ||
            checkAction.error) && (
            <div
              className="alert alert-error"
              role="alert"
            >
              {conflictAlert ||
                bookAction.error ||
                checkAction.error}
            </div>
          )}

          {!activeVenue ? (
            <div className="panel empty-box">
              <p>
                Chọn một cụm sân bên trái để xem lưới khung giờ trống.
              </p>
            </div>
          ) : (
            <AvailabilityMatrixRoot
              columns={currentMatrixColumns}
              selectedSlots={selectedSlots}
              totalPrice={totalPrice}
              selectionNotice={selectionNotice}
              isSelected={(slot) =>
                selectedSlots.some(
                  (item) =>
                    item.startAt === slot.startAt &&
                    item.endAt === slot.endAt,
                )
              }
              onToggleSlot={handleToggleCourtDaySlot}
            >
              <AvailabilityMatrixHeader
                title={
                  gridMode === 'court' &&
                  courtGridQuery.data
                    ? `${courtGridQuery.data.venue.name} · ${courtGridQuery.data.court.name}`
                    : `${activeVenue.name} (${filters.date})`
                }
                subtitle={
                  gridMode === 'court'
                    ? 'Lưới Ngày × Khung giờ trong 7 ngày tới'
                    : 'Lưới Sân con × Khung giờ trong ngày'
                }
                actions={
                  <div
                    className="mode-toggle"
                    role="group"
                    aria-label="Chế độ xem lưới"
                  >
                    <button
                      type="button"
                      className={`btn btn-sm ${
                        gridMode === 'venue'
                          ? 'btn-primary'
                          : 'btn-muted'
                      }`}
                      onClick={() => {
                        dispatch(setGridMode('venue'));
                        clearSelections();
                      }}
                    >
                      Sân × Giờ
                    </button>

                    <button
                      type="button"
                      className={`btn btn-sm ${
                        gridMode === 'court'
                          ? 'btn-primary'
                          : 'btn-muted'
                      }`}
                      disabled={
                        !selectedCourtId &&
                        !activeVenue.courts[0]?.id
                      }
                      onClick={() => {
                        const targetCourtId =
                          selectedCourtId ??
                          activeVenue.courts[0]?.id ??
                          null;

                        if (targetCourtId) {
                          dispatch(selectCourt(targetCourtId));
                        }

                        dispatch(setGridMode('court'));
                        clearSelections();
                      }}
                    >
                      Ngày × Giờ (7 ngày)
                    </button>
                  </div>
                }
              />

              <AvailabilityMatrixLegend />

              {gridMode === 'venue' && (
                <>
                  {venueGridQuery.loading && (
                    <p className="matrix-loading">
                      Đang tải lịch sân theo ngày...
                    </p>
                  )}

                  {venueGridQuery.error && (
                    <p className="alert alert-error">
                      {venueGridQuery.error}
                    </p>
                  )}

                  {!venueGridQuery.loading &&
                    venueGridQuery.data && (
                      <AvailabilityMatrixGrid
                        rowHeaderLabel="Sân con"
                      >
                        {venueGridQuery.data.matrix.rows.map(
                          (row) => {
                            const rowSlots =
                              selections[row.key] ?? [];

                            return (
                              <tr key={row.key}>
                                <th
                                  scope="row"
                                  className="matrix-sticky-col matrix-row-head"
                                >
                                  <span>{row.label}</span>

                                  <small>
                                    {String(row.metadata?.availableCount ?? 0)} giờ trống
                                  </small>

                                  {rowSlots.length > 0 && (
                                    <small className="selected-court-hint">
                                      Đã chọn {rowSlots.length} giờ
                                    </small>
                                  )}
                                </th>

                                {row.cells.map((slot) => {
                                  const selected =
                                    rowSlots.some(
                                      (item) =>
                                        item.startAt === slot.startAt,
                                    );

                                  const isAvailable =
                                    slot.status === 'AVAILABLE';

                                  const statusClass = selected
                                    ? 'is-selected'
                                    : slot.status === 'AVAILABLE'
                                      ? 'is-available'
                                      : slot.status === 'BOOKED'
                                        ? 'is-booked'
                                        : slot.status === 'MAINTENANCE'
                                          ? 'is-maintenance'
                                          : slot.status === 'PAST'
                                            ? 'is-past'
                                            : 'is-closed';

                                  return (
                                    <td
                                      key={`${row.key}-${slot.startTime}`}
                                    >
                                      <button
                                        type="button"
                                        className={`slot-btn ${statusClass}`}
                                        disabled={!isAvailable}
                                        aria-pressed={selected}
                                        title={
                                          slot.maintenanceReason
                                            ? `Bảo trì: ${slot.maintenanceReason}`
                                            : `${row.label} (${slot.startTime}-${slot.endTime})`
                                        }
                                        onClick={() =>
                                          handleToggleVenueCourtSlot(
                                            row.key,
                                            slot,
                                          )
                                        }
                                      >
                                        {isAvailable ? (
                                          <strong className="slot-price">
                                            {formatVnd(slot.price)}
                                          </strong>
                                        ) : (
                                          <span className="slot-state-text">
                                            {slot.status === 'BOOKED'
                                              ? 'Đã đặt'
                                              : slot.status ===
                                                  'MAINTENANCE'
                                                ? 'Bảo trì'
                                                : slot.status === 'PAST'
                                                  ? 'Đã qua'
                                                  : 'Đóng'}
                                          </span>
                                        )}
                                      </button>
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          },
                        )}
                      </AvailabilityMatrixGrid>
                    )}
                </>
              )}

              {gridMode === 'court' && (
                <>
                  {courtGridQuery.loading && (
                    <p className="matrix-loading">
                      Đang tải lịch 7 ngày...
                    </p>
                  )}

                  {courtGridQuery.error && (
                    <p className="alert alert-error">
                      {courtGridQuery.error}
                    </p>
                  )}

                  {!courtGridQuery.loading &&
                    courtGridQuery.data && (
                      <AvailabilityMatrixGrid
                        rowHeaderLabel="Ngày"
                      >
                        {courtGridQuery.data.matrix.rows.map(
                          (row) => {
                            const weekdayIdx = Number(
                              row.metadata?.weekday ?? 0,
                            );

                            const weekdayText =
                              WEEKDAY_LABELS[weekdayIdx] ?? '';

                            const availCount = Number(
                              row.metadata?.availableCount ?? 0,
                            );

                            return (
                              <AvailabilityMatrixRow
                                key={row.key}
                                rowLabel={row.label}
                                rowMeta={`${weekdayText} · ${availCount} trống`}
                                cells={row.cells}
                              />
                            );
                          },
                        )}
                      </AvailabilityMatrixGrid>
                    )}
                </>
              )}

              <AvailabilityMatrixSummary>
                <form
                  className="booking-confirm-form"
                  onSubmit={handleSubmitBooking}
                >
                  {gridMode === 'venue' &&
                    selectedCourtCount > 0 && (
                      <div className="multi-selection-summary">
                        <strong>
                          Đang chọn {selectedCourtCount} sân con
                        </strong>

                        {Object.entries(activeSelections).map(
                          ([courtId, slots]) => {
                            const court = activeVenue.courts.find(
                              (item) => item.id === courtId,
                            );

                            return (
                              <p key={courtId}>
                                {court?.name ?? courtId}: {slots.length}{' '}
                                khung giờ ·{' '}
                                {formatVnd(
                                  slots.reduce(
                                    (sum, slot) =>
                                      sum + slot.price,
                                    0,
                                  ),
                                )}
                              </p>
                            );
                          },
                        )}
                      </div>
                    )}

                  <input
                    type="text"
                    placeholder="Ghi chú cho chủ sân (tùy chọn)..."
                    maxLength={500}
                    value={notes}
                    onChange={(event) =>
                      setNotes(event.target.value)
                    }
                  />

                  <div className="confirm-buttons">
                    <button
                      type="button"
                      className="btn btn-muted"
                      disabled={!canCheckAvailability}
                      onClick={() =>
                        void handleCheckAvailability()
                      }
                    >
                      {checkAction.pending
                        ? 'Đang kiểm tra...'
                        : 'Kiểm tra trống'}
                    </button>

                    <button
                      type="button"
                      className="btn btn-outline"
                      disabled={
                        selectedSlotCount === 0 ||
                        bookAction.pending
                      }
                      onClick={clearSelections}
                    >
                      Bỏ chọn
                    </button>

                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={!canSubmitBooking}
                    >
                      {bookAction.pending
                        ? 'Đang đặt...'
                        : selectedCourtCount > 1
                          ? `Đặt ${selectedCourtCount} sân`
                          : 'Xác nhận đặt sân'}
                    </button>
                  </div>
                </form>

                {!isAuthenticated && (
                  <p className="auth-hint">
                    Bạn cần{' '}
                    <Link to="/login">đăng nhập</Link>{' '}
                    tài khoản khách hàng để đặt sân.
                  </p>
                )}

                {isAuthenticated &&
                  user?.role !== 'CUSTOMER' && (
                    <p className="auth-hint">
                      Chức năng đặt sân chỉ dành cho tài khoản khách hàng.
                      Bạn đang đăng nhập với quyền{' '}
                      <strong>{user?.role}</strong>.
                    </p>
                  )}

                {checkResult?.available && (
                  <p className="check-ok">
                    ✓ Các khung giờ đã chọn còn trống!
                    {' '}Tổng chi phí xác thực từ server:{' '}
                    <strong>
                      {formatVnd(getAvailabilityTotal(checkResult))}
                    </strong>
                  </p>
                )}
              </AvailabilityMatrixSummary>
            </AvailabilityMatrixRoot>
          )}
        </section>
      </div>
    </div>
  );
}
