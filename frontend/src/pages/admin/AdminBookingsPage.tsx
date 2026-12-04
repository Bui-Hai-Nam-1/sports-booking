
import { useState } from 'react';
import { usePaginatedQuery } from '../../hooks/usePaginatedQuery';
import {
  fetchOwnerBookings,
  rejectOwnerBooking,
  completeOwnerBooking,
} from '../../features/bookings/api';
import type { BookingQueryParams } from '../../features/bookings/api';
import type { Booking, BookingStatus } from '../../types';
import { DataTable } from '../../components/common/DataTable';
import type { Column } from '../../components/common/DataTable';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { ErrorState } from '../../components/common/ErrorState';
import { useMutation } from '../../hooks/useMutation';
import {
  BOOKING_STATUS_LABELS,
  REFUND_STATUS_LABELS,
} from '../../types';
import './AdminBookingsPage.css';

export function AdminBookingsPage() {
  const [rejectingBooking, setRejectingBooking] =
    useState<Booking | null>(null);

  const [rejectReason, setRejectReason] = useState('');
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const {
    items,
    total,
    page,
    pageSize,
    totalPages,
    loading,
    error,
    filters,
    setFilters,
    setPage,
    refetch,
  } = usePaginatedQuery<Booking, BookingQueryParams>({
    fetcher: fetchOwnerBookings,
    initialFilters: {
      status: undefined,
      dateFrom: undefined,
      dateTo: undefined,
    },
    initialPage: 1,
    initialPageSize: 10,
  });

  // Admin từ chối đơn đặt sân
  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      rejectOwnerBooking(id, reason),
    onSuccess: () => {
      setSuccessMessage('Đã từ chối đơn đặt sân thành công.');
      setRejectingBooking(null);
      setRejectReason('');
      refetch();
    },
  });

  // Admin cập nhật đơn đã kết thúc thành hoàn thành
  const completeMutation = useMutation({
    mutationFn: (id: string) => completeOwnerBooking(id),
    onSuccess: () => {
      setSuccessMessage('Đã cập nhật đơn sang trạng thái hoàn thành.');
      refetch();
    },
  });

  const columns: Column<Booking>[] = [
    {
      key: 'customer',
      header: 'Khách hàng',
      render: (row) => (
        <div className="admin-booking-customer">
          <strong>{row.user?.fullName || 'Khách hàng'}</strong>
          <div className="text-muted text-sm">
            {row.user?.email || 'Chưa có email'}
          </div>
        </div>
      ),
    },
    {
      key: 'court',
      header: 'Sân đặt',
      render: (row) => (
        <div>
          <strong>{row.court?.name || 'Không xác định'}</strong>
          <div className="text-muted text-sm">
            {row.court?.venue?.name || 'Không xác định cụm sân'}
          </div>
        </div>
      ),
    },
    {
      key: 'time',
      header: 'Thời gian',
      render: (row) => {
        const start = new Date(row.startAt);
        const end = new Date(row.endAt);

        return (
          <div>
            <strong>{start.toLocaleDateString('vi-VN')}</strong>
            <div className="text-muted text-sm">
              {start.toLocaleTimeString('vi-VN', {
                hour: '2-digit',
                minute: '2-digit',
              })}
              {' - '}
              {end.toLocaleTimeString('vi-VN', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </div>
          </div>
        );
      },
    },
    {
      key: 'price',
      header: 'Tổng tiền',
      align: 'right',
      render: (row) => (
        <strong className="admin-booking-price">
          {Number(row.totalPrice).toLocaleString('vi-VN')} đ
        </strong>
      ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      align: 'center',
      render: (row) => (
        <StatusBadge status={row.status} type="booking" />
      ),
    },
    {
      key: 'refund',
      header: 'Hoàn tiền',
      align: 'center',
      render: (row) => {
        if (!row.refund) {
          return <span className="admin-refund-empty">Không có</span>;
        }

        return (
          <div className="admin-refund-info">
            <span
              className={`admin-refund-badge admin-refund-${row.refund.status.toLowerCase()}`}
            >
              {REFUND_STATUS_LABELS[row.refund.status]}
            </span>
            <strong>
              {Number(row.refund.amount).toLocaleString('vi-VN')} đ
            </strong>
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'center',
      render: (row) => (
        <div className="admin-booking-actions">
          {row.status === 'PENDING' && (
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                setSuccessMessage(null);
                setRejectingBooking(row);
              }}
            >
              Từ chối
            </Button>
          )}

          {row.status === 'CONFIRMED' &&
            new Date(row.endAt).getTime() <= Date.now() && (
              <Button
                variant="success"
                size="sm"
                loading={completeMutation.isPending}
                onClick={() => {
                  setSuccessMessage(null);
                  completeMutation.mutate(row.id);
                }}
              >
                Hoàn thành
              </Button>
            )}

          {row.status === 'CONFIRMED' &&
            new Date(row.endAt).getTime() > Date.now() && (
              <span className="text-muted text-sm">
                Chưa kết thúc
              </span>
            )}

          {row.status === 'COMPLETED' && (
            <span className="admin-booking-completed">
              Đã hoàn thành
            </span>
          )}

          {row.status === 'CANCELLED' && (
            <span className="text-muted text-sm">Đã hủy</span>
          )}

          {row.status === 'REJECTED' && (
            <span className="text-muted text-sm">Đã từ chối</span>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="page-container admin-bookings-page">
      <div className="page-header">
        <div>
          <h2>Quản lý đơn đặt sân</h2>
          <p>
            Theo dõi và quản lý tất cả đơn đặt sân trên hệ thống.
          </p>
        </div>

        <div className="admin-booking-total">
          <span>Tổng số đơn</span>
          <strong>{total}</strong>
        </div>
      </div>

      {successMessage && (
        <div className="alert alert-success" role="status">
          <span>{successMessage}</span>
          <button
            type="button"
            className="alert-close"
            onClick={() => setSuccessMessage(null)}
            aria-label="Đóng thông báo"
          >
            ×
          </button>
        </div>
      )}

      {(rejectMutation.error || completeMutation.error) && (
        <div className="alert alert-danger" role="alert">
          {rejectMutation.error || completeMutation.error}
        </div>
      )}

      <div className="admin-booking-filter">
        <div className="admin-booking-filter-heading">
          <div>
            <h3>Bộ lọc đơn đặt sân</h3>
            <p>Lọc đơn theo trạng thái và thời gian đặt sân.</p>
          </div>

          <button
            type="button"
            className="filter-reset"
            onClick={() => {
              setFilters({
                status: undefined,
                dateFrom: undefined,
                dateTo: undefined,
              });
              setPage(1);
            }}
          >
            Xóa bộ lọc
          </button>
        </div>

        <div className="admin-booking-filter-fields">
          <div className="filter-item">
            <label htmlFor="admin-booking-status">Trạng thái</label>
            <select
              id="admin-booking-status"
              className="form-select"
              value={filters.status || ''}
              onChange={(e) => {
                setFilters((prev) => ({
                  ...prev,
                  status: e.target.value
                    ? (e.target.value as BookingStatus)
                    : undefined,
                }));
                setPage(1);
              }}
            >
              <option value="">Tất cả trạng thái</option>
              {Object.entries(BOOKING_STATUS_LABELS).map(([key, value]) => (
                <option key={key} value={key}>
                  {value}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-item">
            <label htmlFor="admin-booking-date-from">Từ ngày</label>
            <input
              id="admin-booking-date-from"
              type="date"
              className="form-input"
              value={filters.dateFrom || ''}
              onChange={(e) => {
                setFilters((prev) => ({
                  ...prev,
                  dateFrom: e.target.value || undefined,
                }));
                setPage(1);
              }}
            />
          </div>

          <div className="filter-item">
            <label htmlFor="admin-booking-date-to">Đến ngày</label>
            <input
              id="admin-booking-date-to"
              type="date"
              className="form-input"
              min={filters.dateFrom || undefined}
              value={filters.dateTo || ''}
              onChange={(e) => {
                setFilters((prev) => ({
                  ...prev,
                  dateTo: e.target.value || undefined,
                }));
                setPage(1);
              }}
            />
          </div>
        </div>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : (
        <>
          <div className="admin-booking-table-heading">
            <div>
              <h3>Danh sách đơn đặt sân</h3>
              <p>
                Đang hiển thị {items.length} đơn trên trang hiện tại.
              </p>
            </div>
          </div>

          <div className="admin-booking-table-wrapper">
            <DataTable
              data={items}
              columns={columns}
              loading={loading}
              emptyText="Chưa có đơn đặt sân nào trên hệ thống."
            >
              <DataTable.Header />
              <DataTable.Body />
              <DataTable.Empty />
            </DataTable>
          </div>

          <DataTable.Pagination
            page={page}
            pageSize={pageSize}
            total={total}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </>
      )}

      <Modal
        isOpen={Boolean(rejectingBooking)}
        onClose={() => {
          if (!rejectMutation.isPending) {
            setRejectingBooking(null);
            setRejectReason('');
          }
        }}
        title="Từ chối đơn đặt sân"
        footer={
          <div className="modal-actions">
            <Button
              variant="outline"
              disabled={rejectMutation.isPending}
              onClick={() => {
                setRejectingBooking(null);
                setRejectReason('');
              }}
            >
              Hủy
            </Button>

            <Button
              variant="danger"
              loading={rejectMutation.isPending}
              onClick={() => {
                if (rejectingBooking) {
                  rejectMutation.mutate({
                    id: rejectingBooking.id,
                    reason: rejectReason.trim() || undefined,
                  });
                }
              }}
            >
              Xác nhận từ chối
            </Button>
          </div>
        }
      >
        <div className="admin-reject-form">
          <p>
            Bạn có chắc chắn muốn từ chối đơn đặt sân này không?
          </p>

          <div>
            <span>Sân đặt</span>
            <strong>
              {rejectingBooking?.court?.name || 'Không xác định'}
            </strong>
          </div>

          <div>
            <span>Khách hàng</span>
            <strong>
              {rejectingBooking?.user?.fullName || 'Khách hàng'}
            </strong>
          </div>

          <div className="form-group">
            <label htmlFor="admin-reject-reason">
              Lý do từ chối (không bắt buộc)
            </label>
            <textarea
              id="admin-reject-reason"
              className="form-textarea"
              rows={4}
              maxLength={500}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Nhập lý do từ chối..."
            />
            <span className="character-count">
              {rejectReason.length}/500 ký tự
            </span>
          </div>
        </div>
      </Modal>
    </div>
  );
}
