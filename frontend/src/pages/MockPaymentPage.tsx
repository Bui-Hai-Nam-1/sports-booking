
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { formatVnd } from '../components/booking/availability-matrix-context';
import {
  getBookingById,
  mockBookingPayment,
} from '../lib/bookingApi';

import type {
  BookingRecord,
  MockPaymentResult,
} from '../types/booking';

import './MockPaymentPage.css';

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function formatCountdown(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;

  return `${String(minutes).padStart(2, '0')}:${String(
    remaining,
  ).padStart(2, '0')}`;
}

function getErrorMessage(error: unknown): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'response' in error
  ) {
    const response = (
      error as {
        response?: {
          data?: { message?: string | string[] };
        };
      }
    ).response;

    const message = response?.data?.message;

    if (Array.isArray(message)) {
      return message.join(', ');
    }

    if (message) {
      return message;
    }
  }

  return 'Có lỗi xảy ra. Vui lòng thử lại.';
}

export function MockPaymentPage() {
  const { bookingId } = useParams<{ bookingId: string }>();

  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paymentMessage, setPaymentMessage] = useState<string | null>(
    null,
  );
  const [paymentNow, setPaymentNow] = useState(Date.now());

  const loadBooking = useCallback(async () => {
    if (!bookingId) {
      setError('Không tìm thấy mã lượt đặt.');
      setLoading(false);
      return;
    }

    try {
      setError(null);

      const result = await getBookingById(bookingId);

      setBooking(result);
      setPaymentNow(Date.now());
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    void loadBooking();
  }, [loadBooking]);

  // Lấy toàn bộ booking thuộc cùng đơn cha.
  // Nếu là dữ liệu cũ không có đơn cha thì hiển thị một booking.
  const orderBookings: ReadonlyArray<BookingRecord> =
    booking?.bookingOrder?.bookings ?? (booking ? [booking] : []);

  const orderTotal =
    booking?.bookingOrder?.totalPrice ?? booking?.totalPrice ?? 0;

  const orderId = booking?.bookingOrder?.id ?? booking?.id;

  const isPaymentPending =
    orderBookings.length > 0 &&
    orderBookings.every((item) => item.status === 'PENDING');

  const isConfirmed =
    orderBookings.length > 0 &&
    orderBookings.every((item) => item.status === 'CONFIRMED');

  const paymentExpiry = booking?.expiresAt
    ? new Date(booking.expiresAt).getTime()
    : null;

  const remainingSeconds =
    paymentExpiry !== null
      ? Math.max(
          0,
          Math.floor((paymentExpiry - paymentNow) / 1000),
        )
      : 0;

  const isPaymentExpired =
    paymentExpiry !== null && remainingSeconds <= 0;

  useEffect(() => {
    if (!isPaymentPending || paymentExpiry === null) {
      return;
    }

    const timer = window.setInterval(() => {
      setPaymentNow(Date.now());
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isPaymentPending, paymentExpiry]);

  const handleMockPayment = async (success: boolean) => {
    if (!bookingId || !booking || paymentLoading) {
      return;
    }

    if (!isPaymentPending) {
      setPaymentMessage(
        'Đơn đặt sân không còn ở trạng thái chờ thanh toán.',
      );
      return;
    }

    if (
      !booking.expiresAt ||
      new Date(booking.expiresAt).getTime() <= Date.now()
    ) {
      setPaymentMessage(
        'Đơn đã hết thời gian giữ sân. Vui lòng đặt sân lại.',
      );

      await loadBooking();
      return;
    }

    setPaymentLoading(true);
    setPaymentMessage(null);

    try {
      const result: MockPaymentResult = await mockBookingPayment(
        bookingId,
        success,
      );

      // Tải lại booking kèm toàn bộ đơn cha và các booking con.
      await loadBooking();

      setPaymentMessage(
        result.message ||
          (result.success
            ? 'Thanh toán toàn bộ đơn thành công!'
            : 'Thanh toán thất bại. Bạn có thể thử lại.'),
      );
    } catch (err) {
      setPaymentMessage(getErrorMessage(err));
      await loadBooking();
    } finally {
      setPaymentLoading(false);
    }
  };

  if (loading) {
    return (
      <main className="mock-payment-page">
        <div className="mock-payment-card">
          <p>Đang tải thông tin thanh toán...</p>
        </div>
      </main>
    );
  }

  if (error || !booking) {
    return (
      <main className="mock-payment-page">
        <div className="mock-payment-card">
          <h1>Không thể tải thông tin thanh toán</h1>

          <p className="mock-payment-error">
            {error || 'Không tìm thấy lượt đặt.'}
          </p>

          <p>
            Hãy đăng nhập bằng tài khoản khách hàng đã tạo lượt đặt
            rồi thử mở lại đường dẫn QR.
          </p>

          <Link className="mock-payment-link" to="/my/bookings">
            Xem đơn đặt của tôi
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mock-payment-page">
      <div className="mock-payment-card">
        <p className="mock-payment-eyebrow">
          SPORTS BOOKING
        </p>

        <h1>
          {isConfirmed
            ? 'Thanh toán thành công'
            : isPaymentPending
              ? 'Xác nhận thanh toán'
              : 'Thông tin đơn đặt sân'}
        </h1>

        <div className="mock-payment-status">
          Trạng thái đơn:{' '}
          <strong>
            {isConfirmed
              ? 'CONFIRMED'
              : isPaymentPending
                ? 'PENDING'
                : 'Đã thay đổi'}
          </strong>
        </div>

        <section className="mock-payment-details">
          <h2>Thông tin đơn đặt sân</h2>

          <div className="mock-payment-row">
            <span>Mã đơn</span>
            <strong>{orderId}</strong>
          </div>

          <div className="mock-payment-row">
            <span>Số lượng sân</span>
            <strong>{orderBookings.length} sân</strong>
          </div>

          {orderBookings.map((item, index) => (
            <div
              key={item.id}
              style={{
                borderTop: '1px solid #e5e7eb',
                marginTop: '16px',
                paddingTop: '16px',
              }}
            >
              <h3>
                Sân {index + 1}: {item.court.name}
              </h3>

              <div className="mock-payment-row">
                <span>Mã lượt đặt</span>
                <strong>{item.id}</strong>
              </div>

              <div className="mock-payment-row">
                <span>Cụm sân</span>
                <strong>{item.court.venue.name}</strong>
              </div>

              <div className="mock-payment-row">
                <span>Địa chỉ</span>
                <strong>{item.court.venue.address}</strong>
              </div>

              <div className="mock-payment-row">
                <span>Môn thể thao</span>
                <strong>{item.court.sportType}</strong>
              </div>

              <div className="mock-payment-row">
                <span>Bắt đầu</span>
                <strong>{formatDateTime(item.startAt)}</strong>
              </div>

              <div className="mock-payment-row">
                <span>Kết thúc</span>
                <strong>{formatDateTime(item.endAt)}</strong>
              </div>

              <div className="mock-payment-row">
                <span>Tiền sân</span>
                <strong>
                  {formatVnd(Number(item.totalPrice))}
                </strong>
              </div>

              <div className="mock-payment-row">
                <span>Trạng thái sân</span>
                <strong>{item.status}</strong>
              </div>
            </div>
          ))}

          <div className="mock-payment-row mock-payment-total">
            <span>Tổng tiền toàn đơn</span>
            <strong>{formatVnd(Number(orderTotal))}</strong>
          </div>
        </section>

        {isPaymentPending && (
          <section className="mock-payment-actions">
            {isPaymentExpired ? (
              <p className="mock-payment-error">
                Đã hết thời gian giữ sân. Đơn không thể thanh toán tiếp.
              </p>
            ) : paymentExpiry !== null ? (
              <p className="mock-payment-countdown">
                Thời gian giữ sân còn lại:{' '}
                <strong>{formatCountdown(remainingSeconds)}</strong>
              </p>
            ) : (
              <p className="mock-payment-error">
                Không tìm thấy thời hạn thanh toán của đơn.
              </p>
            )}

            <p>
              Bạn đang thanh toán cho toàn bộ {orderBookings.length} sân,
              không phải thanh toán riêng từng sân.
            </p>

            <div className="mock-payment-buttons">
              <button
                type="button"
                className="mock-payment-success-button"
                disabled={
                  paymentLoading ||
                  isPaymentExpired ||
                  paymentExpiry === null
                }
                onClick={() => void handleMockPayment(true)}
              >
                {paymentLoading
                  ? 'Đang xử lý...'
                  : `Thanh toán ${formatVnd(Number(orderTotal))}`}
              </button>

              <button
                type="button"
                className="mock-payment-failure-button"
                disabled={
                  paymentLoading ||
                  isPaymentExpired ||
                  paymentExpiry === null
                }
                onClick={() => void handleMockPayment(false)}
              >
                Mô phỏng thanh toán thất bại
              </button>
            </div>
          </section>
        )}

        {paymentMessage && (
          <p
            className={
              isConfirmed
                ? 'mock-payment-success-message'
                : 'mock-payment-error'
            }
            role="status"
          >
            {paymentMessage}
          </p>
        )}

        {!isPaymentPending && !isConfirmed && (
          <p className="mock-payment-note">
            Đơn đặt sân hiện không còn ở trạng thái chờ thanh toán.
          </p>
        )}

        <p className="mock-payment-note">
          Đây là chức năng thanh toán mô phỏng, không phát sinh giao dịch
          hoặc chuyển tiền thật.
        </p>

        <Link className="mock-payment-link" to="/my/bookings">
          Quay lại đơn đặt của tôi
        </Link>
      </div>
    </main>
  );
}
