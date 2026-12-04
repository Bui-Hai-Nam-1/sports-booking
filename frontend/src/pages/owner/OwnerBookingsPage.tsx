
import { useState } from 'react';
import { usePaginatedQuery } from '../../hooks/usePaginatedQuery';
import {
  fetchOwnerBookings,
  confirmOwnerBooking,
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
import './OwnerBookingsPage.css';

export function OwnerBookingsPage() {
  const [rejectingBooking, setRejectingBooking] =
    useState<Booking | null>(null);

  const [rejectReason, setRejectReason] = useState('');
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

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

  // Xác nhận booking
  const confirmMutation = useMutation({
    mutationFn: (id: string) => confirmOwnerBooking(id),
    onSuccess: () => {
      setActionSuccess('Đã xác nhận đơn đặt sân thành công');
      refetch();
    },
  });

  // Từ chối booking
  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      rejectOwnerBooking(id, reason),
    onSuccess: () => {
      setActionSuccess('Đã từ chối đơn đặt sân');
      setRejectingBooking(null);
      setRejectReason('');
      refetch();
    },
  });

  // Hoàn thành booking
  const completeMutation = useMutation({
    mutationFn: (id: string) => completeOwnerBooking(id),
    onSuccess: () => {
      setActionSuccess(
        'Đã chuyển đơn sang trạng thái Hoàn thành (COMPLETED)',
      );
      refetch();
    },
  });

  // Danh sách cột
  const columns: Column<Booking>[] = [
    {
      key: 'customer',
      header: 'Khách hàng',
      render: (row) => (
        <div className="booking-customer">
          <strong>{row.user?.fullName || 'Khách'}</strong>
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
        <div className="booking-court">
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
          <div className="booking-time">
            <strong>
              {start.toLocaleDateString('vi-VN')}
            </strong>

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
        <span className="price-tag">
          {Number(row.totalPrice).toLocaleString('vi-VN')} đ
        </span>
      ),
    },

    {
      key: 'status',
      header: 'Trạng thái',
      align: 'center',
      render: (row) => (
        <StatusBadge
          status={row.status}
          type="booking"
        />
      ),
    },

    {
      key: 'refund',
      header: 'Hoàn tiền',
      align: 'center',
      render: (row) => {
        if (!row.refund) {
          return (
            <span className="refund-empty">
              Không có
            </span>
          );
        }

        const refundStatus = row.refund.status;

        return (
          <div className="refund-info">
            <span
              className={`refund-badge refund-${refundStatus.toLowerCase()}`}
            >
              {REFUND_STATUS_LABELS[refundStatus]}
            </span>

            <span className="refund-amount">
              {Number(row.refund.amount).toLocaleString('vi-VN')} đ
            </span>
          </div>
        );
      },
    },

    {
      key: 'actions',
      header: 'Thao tác',
      align: 'center',
      render: (row) => (
        <div className="btn-group">
          {row.status === 'PENDING' && (
            <>
              <Button
                variant="success"
                size="sm"
                onClick={() => {
                  setActionSuccess(null);
                  confirmMutation.mutate(row.id);
                }}
                loading={confirmMutation.isPending}
              >
                Duyệt
              </Button>

              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  setActionSuccess(null);
                  setRejectingBooking(row);
                }}
              >
                Từ chối
              </Button>
            </>
          )}

          {row.status === 'CONFIRMED' &&
            (new Date(row.endAt).getTime() <= Date.now() ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setActionSuccess(null);
                  completeMutation.mutate(row.id);
                }}
                loading={completeMutation.isPending}
              >
                Hoàn thành
              </Button>
            ) : (
              <span className="text-muted text-sm">
                Chưa kết thúc
              </span>
            ))}

          {row.status === 'COMPLETED' && (
            <span className="action-completed">
              Đã hoàn thành
            </span>
          )}

          {row.status === 'CANCELLED' && (
            <span className="text-muted text-sm">
              Đã hủy
            </span>
          )}

          {row.status === 'REJECTED' && (
            <span className="text-muted text-sm">
              Đã từ chối
            </span>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="page-container owner-bookings-page">

      {/* HEADER */}
      <div className="page-header">
        <div>
          <h2>Quản lý đơn đặt sân</h2>
          <p>
            Theo dõi, xác nhận và quản lý các đơn đặt sân thể thao của bạn.
          </p>
        </div>

        <div className="booking-total">
          <span>Tổng số đơn</span>
          <strong>{total}</strong>
        </div>
      </div>

      {/* SUCCESS MESSAGE */}
      {actionSuccess && (
        <div className="alert alert-success" role="status">
          <span>{actionSuccess}</span>
          <button
            type="button"
            className="alert-close"
            onClick={() => setActionSuccess(null)}
            aria-label="Đóng thông báo"
          >
            ×
          </button>
        </div>
      )}

      {/* ERROR MESSAGE */}
      {(confirmMutation.error ||
        rejectMutation.error ||
        completeMutation.error) && (
        <div className="alert alert-danger" role="alert">
          {confirmMutation.error ||
            rejectMutation.error ||
            completeMutation.error}
        </div>
      )}

      {/* FILTER BAR */}
<div className="filter-section">
  <div className="filter-heading">
    <div className="filter-heading-info">
      <h3>Bộ lọc đơn đặt sân</h3>
      <p>Tìm kiếm đơn theo trạng thái và thời gian</p>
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
      <span>↺</span>
      Xóa bộ lọc
    </button>
  </div>

  <div className="filter-bar">
    <div className="filter-item">
      <label htmlFor="owner-filter-status" className="filter-label">
        Trạng thái
      </label>

      <select
        id="owner-filter-status"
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
      <label htmlFor="owner-date-from" className="filter-label">
        Từ ngày
      </label>

      <input
        id="owner-date-from"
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
      <label htmlFor="owner-date-to" className="filter-label">
        Đến ngày
      </label>

      <input
        id="owner-date-to"
        type="date"
        className="form-input"
        value={filters.dateTo || ''}
        min={filters.dateFrom || undefined}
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

      {/* BOOKING TABLE */}
      {error ? (
        <ErrorState
          message={error}
          onRetry={refetch}
        />
      ) : (
        <>
          <div className="booking-table-heading">
            <div>
              <h3>Danh sách đơn đặt sân</h3>
              <p>
                Hiển thị {items.length} đơn trong trang hiện tại
              </p>
            </div>
          </div>

          <div className="booking-table-wrapper">
            <DataTable
              data={items}
              columns={columns}
              loading={loading}
              emptyText="Chưa có đơn đặt sân nào thuộc các cụm sân của bạn."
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

      {/* REJECT BOOKING MODAL */}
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
              onClick={() => {
                setRejectingBooking(null);
                setRejectReason('');
              }}
              disabled={rejectMutation.isPending}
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
        <div className="form-layout">
          <div className="reject-warning">
            <p>
              Bạn có chắc chắn muốn từ chối đơn đặt sân này không?
            </p>
          </div>

          <div className="reject-booking-info">
            <div>
              <span>Sân đặt</span>
              <strong>
                {rejectingBooking?.court?.name || 'Không xác định'}
              </strong>
            </div>

            <div>
              <span>Khách hàng</span>
              <strong>
                {rejectingBooking?.user?.fullName || 'Khách'}
              </strong>
            </div>
          </div>

          <div className="form-group">
            <label
              htmlFor="reject-reason"
              className="form-label"
            >
              Lý do từ chối
              <span className="optional-label"> (Tùy chọn)</span>
            </label>

            <textarea
              id="reject-reason"
              className="form-textarea"
              rows={4}
              maxLength={500}
              placeholder="Ví dụ: Sân đang trong thời gian bảo dưỡng..."
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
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
