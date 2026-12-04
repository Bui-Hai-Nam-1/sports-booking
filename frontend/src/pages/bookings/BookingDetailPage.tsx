
import { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';

import {
  fetchBookingDetail,
  cancelCustomerBooking,
} from '../../features/bookings/api';

import type { Booking } from '../../types';
import { REFUND_STATUS_LABELS } from '../../types';

import { StatusBadge } from '../../components/common/StatusBadge';
import { Button } from '../../components/common/Button';
import { LoadingState } from '../../components/common/LoadingState';
import { ErrorState } from '../../components/common/ErrorState';
import { RatingStars } from '../../components/common/RatingStars';

import { ReviewFormModal } from '../../features/reviews/ReviewFormModal';
import { ComplaintFormModal } from '../../features/complaints/ComplaintFormModal';

import { useMutation } from '../../hooks/useMutation';

import './BookingDetailPage.css';

export function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [isReviewOpen, setIsReviewOpen] = useState<boolean>(false);
  const [isComplaintOpen, setIsComplaintOpen] = useState<boolean>(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Load booking detail
  const loadDetail = useCallback(async () => {
    if (!id) {
      setError('Không tìm thấy mã đơn đặt sân.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const data = await fetchBookingDetail(id);
      setBooking(data);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể tải chi tiết đơn đặt sân.',
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  // Cancel booking
  const cancelMutation = useMutation({
    mutationFn: () => cancelCustomerBooking(id!),

    onSuccess: (updated) => {
      setBooking((prev) =>
        prev
          ? { ...prev, status: updated.status }
          : updated,
      );

      setActionSuccess('Đã hủy đơn đặt sân thành công.');
    },
  });

  if (loading) {
    return (
      <LoadingState message="Đang tải thông tin đơn đặt sân..." />
    );
  }

  if (error || !booking) {
    return (
      <ErrorState
        message={error || 'Không tìm thấy đơn đặt sân.'}
        onRetry={loadDetail}
      />
    );
  }

  const startAt = new Date(booking.startAt);
  const endAt = new Date(booking.endAt);

  const isPast = endAt <= new Date();

  // Customer can cancel at least 2 hours before starting.
  const canCancel =
    (booking.status === 'PENDING' ||
      booking.status === 'CONFIRMED') &&
    startAt.getTime() - Date.now() >=
      2 * 60 * 60 * 1000;

  // Customer can review completed bookings without a review.
  const canReview =
    booking.status === 'COMPLETED' &&
    isPast &&
    !booking.review;

  // Customer can complain about confirmed or completed bookings.
  const canComplain =
    booking.status === 'CONFIRMED' ||
    booking.status === 'COMPLETED';

  const formatDateTime = (value: string) => {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return '—';
    }

    return date.toLocaleString('vi-VN');
  };

  const formatDate = (value: Date) => {
    if (Number.isNaN(value.getTime())) {
      return '—';
    }

    return value.toLocaleDateString('vi-VN');
  };

  const formatTime = (value: Date) => {
    if (Number.isNaN(value.getTime())) {
      return '—';
    }

    return value.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="page-container booking-detail-page">

      {/* BREADCRUMB */}
      <div className="breadcrumb">
        <Link to="/my/bookings">
          &larr; Quay lại danh sách đặt sân
        </Link>
      </div>

      {/* PAGE HEADER */}
      <div className="page-header">
        <div>
          <h2>
            Chi tiết đơn đặt #{booking.id.slice(-6)}
          </h2>

          <div className="header-meta">
            <StatusBadge
              status={booking.status}
              type="booking"
            />

            <span className="text-muted">
              Tạo lúc {formatDateTime(booking.createdAt)}
            </span>
          </div>
        </div>

        <div className="header-actions">

          {canCancel && (
            <Button
              variant="danger"
              onClick={() => {
                if (
                  window.confirm(
                    'Bạn có chắc chắn muốn hủy đơn đặt sân này không?',
                  )
                ) {
                  cancelMutation.mutate(undefined);
                }
              }}
              loading={cancelMutation.isPending}
            >
              Hủy đặt sân
            </Button>
          )}

          {canReview && (
            <Button
              variant="primary"
              onClick={() => setIsReviewOpen(true)}
            >
              Viết đánh giá
            </Button>
          )}

          {canComplain && (
            <Button
              variant="outline"
              onClick={() => setIsComplaintOpen(true)}
            >
              Gửi khiếu nại
            </Button>
          )}
        </div>
      </div>

      {/* SUCCESS MESSAGE */}
      {actionSuccess && (
        <div
          className="alert alert-success"
          role="status"
        >
          <span>{actionSuccess}</span>

          <button
            type="button"
            className="booking-alert-close"
            onClick={() => setActionSuccess(null)}
            aria-label="Đóng thông báo"
          >
            ×
          </button>
        </div>
      )}

      {/* CANCEL ERROR */}
      {cancelMutation.error && (
        <div
          className="alert alert-danger"
          role="alert"
        >
          {cancelMutation.error}
        </div>
      )}

      {/* BOOKING INFORMATION */}
      <div className="detail-grid">

        {/* COURT INFORMATION */}
        <div className="detail-card">
          <h3>Thông tin sân thể thao</h3>

          <table className="info-table">
            <tbody>
              <tr>
                <th>Tên sân:</th>
                <td>
                  <strong>
                    {booking.court?.name || '—'}
                  </strong>
                </td>
              </tr>

              <tr>
                <th>Cụm sân:</th>
                <td>
                  {booking.court?.venue?.name || '—'}
                </td>
              </tr>

              <tr>
                <th>Địa chỉ:</th>
                <td>
                  {booking.court?.venue?.address || '—'}
                </td>
              </tr>

              <tr>
                <th>Môn thể thao:</th>
                <td>
                  {booking.court?.sportType || '—'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* TIME AND PAYMENT */}
        <div className="detail-card">
          <h3>Thời gian & Thanh toán</h3>

          <table className="info-table">
            <tbody>
              <tr>
                <th>Ngày chơi:</th>
                <td>{formatDate(startAt)}</td>
              </tr>

              <tr>
                <th>Khung giờ:</th>
                <td>
                  {formatTime(startAt)} - {formatTime(endAt)}
                </td>
              </tr>

              <tr>
                <th>Tổng thanh toán:</th>
                <td>
                  <span className="price-tag text-lg font-bold">
                    {Number(booking.totalPrice).toLocaleString('vi-VN')} đ
                  </span>
                </td>
              </tr>

              <tr>
                <th>Trạng thái:</th>
                <td>
                  <StatusBadge
                    status={booking.status}
                    type="booking"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* REFUND INFORMATION */}
      {booking.refund && (
        <div className="detail-section">
          <div className="detail-card">
            <h3>Thông tin hoàn tiền</h3>

            <table className="info-table">
              <tbody>
                <tr>
                  <th>Trạng thái hoàn tiền:</th>
                  <td>
                    <strong>
                      {REFUND_STATUS_LABELS[booking.refund.status]}
                    </strong>
                  </td>
                </tr>

                <tr>
                  <th>Số tiền hoàn:</th>
                  <td>
                    <span className="price-tag text-lg font-bold">
                      {Number(booking.refund.amount).toLocaleString('vi-VN')} đ
                    </span>
                  </td>
                </tr>

                <tr>
                  <th>Lý do:</th>
                  <td>
                    {booking.refund.reason || '—'}
                  </td>
                </tr>

                {booking.refund.transactionReference && (
                  <tr>
                    <th>Mã giao dịch hoàn tiền:</th>
                    <td>
                      {booking.refund.transactionReference}
                    </td>
                  </tr>
                )}

                {booking.refund.processedAt && (
                  <tr>
                    <th>Thời gian xử lý:</th>
                    <td>
                      {formatDateTime(booking.refund.processedAt)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* NO REFUND */}
      {booking.status === 'CANCELLED' && !booking.refund && (
        <div className="detail-section">
          <div className="detail-card">
            <h3>Thông tin hoàn tiền</h3>

            <p className="text-muted">
              Đơn đặt sân này không có khoản hoàn tiền được ghi nhận.
            </p>
          </div>
        </div>
      )}

      {/* REVIEW INFORMATION */}
      {booking.review && (
        <div className="detail-section">
          <h3>Đánh giá của bạn</h3>

          <div className="review-card">
            <div className="review-rating">
              <RatingStars
                value={booking.review.rating}
                readOnly
                size="md"
              />

              <span className="text-muted text-sm">
                Đánh giá vào{' '}
                {new Date(
                  booking.review.createdAt,
                ).toLocaleDateString('vi-VN')}
              </span>
            </div>

            {booking.review.comment ? (
              <p className="review-comment">
                {booking.review.comment}
              </p>
            ) : (
              <p className="text-muted text-italic">
                Không có lời nhận xét kèm theo.
              </p>
            )}
          </div>
        </div>
      )}

      {/* COMPLAINT HISTORY */}
      <div className="detail-section">
        <div className="complaints-section-header">
          <div>
            <h3>Lịch sử khiếu nại</h3>

            <p className="text-muted">
              Theo dõi các phản ánh và phản hồi từ Ban Quản Trị.
            </p>
          </div>

          <span className="complaint-count">
            {booking.complaints?.length || 0} khiếu nại
          </span>
        </div>

        {booking.complaints && booking.complaints.length > 0 ? (
          <div className="complaints-list">
            {booking.complaints.map((comp) => (
              <div
                key={comp.id}
                className="complaint-card"
              >
                <div className="complaint-header">
                  <div>
                    <span className="complaint-label">
                      KHIẾU NẠI
                    </span>

                    <strong>{comp.subject}</strong>
                  </div>

                  <StatusBadge
                    status={comp.status}
                    type="complaint"
                  />
                </div>

                <p className="complaint-description">
                  {comp.description}
                </p>

                {comp.resolution ? (
                  <div className="resolution-box">
                    <div className="resolution-title">
                      <span>💬</span>

                      <strong>
                        Phản hồi từ Ban Quản Trị
                      </strong>
                    </div>

                    <p>{comp.resolution}</p>
                  </div>
                ) : (
                  <div className="complaint-pending-note">
                    Khiếu nại đang chờ Ban Quản Trị phản hồi.
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="complaint-empty">
            <span>📩</span>

            <strong>Chưa có khiếu nại nào</strong>

            <p>
              Nếu gặp vấn đề với đơn đặt sân, bạn có thể gửi
              khiếu nại để Ban Quản Trị hỗ trợ.
            </p>
          </div>
        )}
      </div>

      {/* REVIEW MODAL */}
      <ReviewFormModal
        isOpen={isReviewOpen}
        onClose={() => setIsReviewOpen(false)}
        bookingId={booking.id}
        courtName={booking.court?.name || 'Sân thể thao'}
        onSuccess={(rev) => {
          setBooking((prev) =>
            prev
              ? {
                  ...prev,
                  review: rev,
                }
              : prev,
          );

          setIsReviewOpen(false);

          setActionSuccess(
            'Đã gửi đánh giá thành công! Cảm ơn bạn đã phản hồi.',
          );
        }}
      />

      {/* COMPLAINT MODAL */}
      <ComplaintFormModal
        isOpen={isComplaintOpen}
        onClose={() => setIsComplaintOpen(false)}
        bookingId={booking.id}
        courtName={booking.court?.name || 'Sân thể thao'}
        onSuccess={(comp) => {
          setBooking((prev) =>
            prev
              ? {
                  ...prev,
                  complaints: [
                    ...(prev.complaints || []),
                    comp,
                  ],
                }
              : prev,
          );

          setIsComplaintOpen(false);

          setActionSuccess(
            'Đã gửi khiếu nại thành công. Ban Quản Trị sẽ xem xét và phản hồi sớm nhất.',
          );
        }}
      />
    </div>
  );
}
