import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import type { RootState } from '../../store';
import { setPreset } from '../../store/dashboardFiltersSlice';
import type { DateRangePreset } from '../../store/dashboardFiltersSlice';

import { fetchOwnerDashboard } from '../../features/dashboard/api';
import type { OwnerDashboardData } from '../../features/dashboard/api';

import { LoadingState } from '../../components/common/LoadingState';
import { ErrorState } from '../../components/common/ErrorState';
import { StatusBadge } from '../../components/common/StatusBadge';

import './OwnerDashboardPage.css';

export function OwnerDashboardPage() {
  const dispatch = useDispatch();

  const { preset, from, to, selectedVenueId } = useSelector(
    (state: RootState) => state.dashboardFilters,
  );

  const [data, setData] = useState<OwnerDashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const res = await fetchOwnerDashboard({
        from,
        to,
        ...(selectedVenueId ? { venueId: selectedVenueId } : {}),
      });

      setData(res);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể tải số liệu thống kê chủ sân.',
      );
    } finally {
      setLoading(false);
    }
  }, [from, to, selectedVenueId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const presets: { id: DateRangePreset; label: string }[] = [
    { id: 'today', label: 'Hôm nay' },
    { id: '7days', label: '7 ngày qua' },
    { id: '30days', label: '30 ngày qua' },
    { id: 'thisMonth', label: 'Tháng này' },
  ];

  return (
    <div className="owner-dashboard">
      {/* Header */}
      <div className="owner-dashboard-header">
        <div>
          <span className="home-eyebrow">OWNER MANAGEMENT</span>

          <h2>Dashboard Thống kê Chủ Sân</h2>

          <p>
            Tổng quan doanh thu, lượt đặt sân và tình hình hoạt động
            của cụm sân.
          </p>
        </div>

        <div className="owner-dashboard-actions">
          {presets.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`btn btn-sm ${
                preset === item.id ? 'btn-primary' : 'btn-outline'
              }`}
              onClick={() => dispatch(setPreset(item.id))}
            >
              {item.label}
            </button>
          ))}

          <Link to="/reports/revenue" className="btn btn-outline btn-sm">
            Chi tiết doanh thu →
          </Link>
        </div>
      </div>

      {/* Quick actions */}
      <div className="owner-dashboard-quick-actions">
        <Link to="/owner/venues" className="owner-quick-action">
          <span className="owner-quick-icon">🏟️</span>

          <span>
            <strong>Quản lý sân</strong>
            <small>Xem và chỉnh sửa cụm sân</small>
          </span>

          <span className="owner-quick-arrow">→</span>
        </Link>

        <Link to="/owner/venues/new" className="owner-quick-action">
          <span className="owner-quick-icon">＋</span>

          <span>
            <strong>Đăng ký sân mới</strong>
            <small>Đưa sân lên hệ thống</small>
          </span>

          <span className="owner-quick-arrow">→</span>
        </Link>

        <Link to="/owner/bookings" className="owner-quick-action">
          <span className="owner-quick-icon">📅</span>

          <span>
            <strong>Quản lý đặt sân</strong>
            <small>Xem và xử lý đơn đặt</small>
          </span>

          <span className="owner-quick-arrow">→</span>
        </Link>

        <Link to="/reports/revenue" className="owner-quick-action">
          <span className="owner-quick-icon">📊</span>

          <span>
            <strong>Báo cáo doanh thu</strong>
            <small>Theo dõi kết quả kinh doanh</small>
          </span>

          <span className="owner-quick-arrow">→</span>
        </Link>
      </div>

      {/* Loading */}
      {loading && (
        <div className="owner-dashboard-loading">
          <LoadingState message="Đang cập nhật số liệu dashboard..." />
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="owner-dashboard-error">
          <ErrorState message={error} onRetry={loadData} />
        </div>
      )}

      {/* Dashboard content */}
      {data && !loading && !error && (
        <>
          {/* KPI Cards */}
          <div className="owner-dashboard-kpi-grid">
            {/* Total bookings */}
            <div className="owner-dashboard-kpi">
              <span className="owner-dashboard-kpi-title">
                Tổng đơn đặt trong kỳ
              </span>

              <span className="owner-dashboard-kpi-value">
                {data.totalBookings}
              </span>

              <span className="owner-dashboard-kpi-sub">
                Bao gồm mọi trạng thái
              </span>
            </div>

            {/* Pending bookings */}
            <div className="owner-dashboard-kpi owner-dashboard-kpi-warning">
              <span className="owner-dashboard-kpi-title">
                Đơn chờ duyệt (PENDING)
              </span>

              <span className="owner-dashboard-kpi-value owner-dashboard-warning">
                {data.pendingBookings}
              </span>

              <Link
                to="/owner/bookings"
                className="owner-dashboard-kpi-link"
              >
                Xử lý đơn →
              </Link>
            </div>

            {/* Completed bookings */}
            <div className="owner-dashboard-kpi owner-dashboard-kpi-success">
              <span className="owner-dashboard-kpi-title">
                Đơn hoàn thành (COMPLETED)
              </span>

              <span className="owner-dashboard-kpi-value owner-dashboard-success">
                {data.completedBookings}
              </span>

              <span className="owner-dashboard-kpi-sub">
                Lượt đã sử dụng sân
              </span>
            </div>

            {/* Revenue */}
            <div className="owner-dashboard-kpi owner-dashboard-kpi-primary">
              <span className="owner-dashboard-kpi-title">
                Doanh thu thực thu
              </span>

              <span className="owner-dashboard-kpi-value owner-dashboard-primary">
                {Number(data.totalRevenue).toLocaleString('vi-VN')} đ
              </span>

              <span className="owner-dashboard-kpi-sub">
                Thanh toán thành công trừ hoàn tiền hoàn tất
              </span>
            </div>
          </div>

          {/* Court statistics */}
<section className="owner-dashboard-section">
  <div className="owner-dashboard-section-header">
    <div>
      <h3>Thống kê chi tiết theo từng sân</h3>
      <p className="owner-dashboard-section-description">
        Tổng hợp lượt đặt hoàn thành và doanh thu của từng sân trong kỳ.
      </p>
    </div>

    <span className="owner-dashboard-count">
      {data.courtStats.length} sân
    </span>
  </div>

  <div className="owner-dashboard-table-wrapper">
    <table className="owner-dashboard-table owner-court-table">
      <thead>
        <tr>
          <th className="owner-col-index">#</th>
          <th>Thông tin sân</th>
          <th>Cụm sân</th>
          <th>Môn thể thao</th>
          <th className="owner-col-right">Lượt hoàn thành</th>
          <th className="owner-col-right">Doanh thu</th>
        </tr>
      </thead>

      <tbody>
        {data.courtStats.length === 0 ? (
          <tr>
            <td colSpan={6} className="owner-dashboard-empty">
              Chưa có dữ liệu thống kê sân trong kỳ này.
            </td>
          </tr>
        ) : (
          data.courtStats.map((court, index) => (
            <tr key={court.courtId}>
              <td className="owner-col-index">
                {String(index + 1).padStart(2, '0')}
              </td>

              <td>
                <div className="owner-court-info">
                  <div className="owner-court-icon">🏟️</div>
                  <div>
                    <strong>{court.courtName}</strong>
                    <small>Mã sân: {court.courtId}</small>
                  </div>
                </div>
              </td>

              <td>
                <span className="owner-venue-name">
                  {court.venueName}
                </span>
              </td>

              <td>
                <span className="owner-sport-badge">
                  {court.sportType}
                </span>
              </td>

              <td className="owner-col-right">
                <span className="owner-booking-count">
                  {court.completedBookingsCount} lượt
                </span>
              </td>

              <td className="owner-col-right">
                <strong className="owner-dashboard-price">
                  {Number(court.revenue).toLocaleString('vi-VN')} đ
                </strong>
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  </div>
</section>

          {/* Recent bookings */}
<section className="owner-dashboard-section">
  <div className="owner-dashboard-section-header">
    <div>
      <h3>Đơn đặt sân gần đây</h3>
      <p className="owner-dashboard-section-description">
        Theo dõi những đơn đặt sân mới nhất trong hệ thống.
      </p>
    </div>

    <Link
      to="/owner/bookings"
      className="owner-dashboard-view-all"
    >
      Xem tất cả đơn
      <span>→</span>
    </Link>
  </div>

  {data.recentBookings.length === 0 ? (
    <div className="owner-booking-empty">
      <div className="owner-booking-empty-icon">📅</div>
      <strong>Chưa có đơn đặt sân</strong>
      <p>Các đơn đặt sân mới sẽ được hiển thị tại đây.</p>
    </div>
  ) : (
    <div className="owner-recent-bookings">
      {data.recentBookings.map((booking, index) => (
        <div className="owner-recent-booking" key={booking.id}>
          <div className="owner-booking-number">
            {String(index + 1).padStart(2, '0')}
          </div>

          <div className="owner-booking-customer">
            <div className="owner-booking-avatar">
              {(booking.user?.fullName || 'K').charAt(0).toUpperCase()}
            </div>

            <div className="owner-booking-customer-info">
              <strong>
                {booking.user?.fullName || 'Khách hàng'}
              </strong>
              <small>
                Mã đơn: {booking.id}
              </small>
            </div>
          </div>

          <div className="owner-booking-court">
            <span className="owner-booking-label">Sân đặt</span>
            <strong>
              {booking.court?.name || 'Chưa xác định'}
            </strong>
          </div>

          <div className="owner-booking-date">
            <span className="owner-booking-label">Thời gian tạo đơn</span>
            <strong>
              {new Date(booking.createdAt).toLocaleDateString('vi-VN')}
            </strong>
            <small>
              {new Date(booking.createdAt).toLocaleTimeString(
                'vi-VN',
                {
                  hour: '2-digit',
                  minute: '2-digit',
                },
              )}
            </small>
          </div>

          <div className="owner-booking-status">
            <StatusBadge
              status={booking.status}
              type="booking"
            />
          </div>
        </div>
      ))}
    </div>
  )}
</section>
        </>
      )}
    </div>
  );
}