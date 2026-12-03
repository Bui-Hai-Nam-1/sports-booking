
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../lib/api';

import {
  fetchAdminDashboard,
  type AdminDashboardData,
} from '../../features/dashboard/api';

import { LoadingState } from '../../components/common/LoadingState';
import { ErrorState } from '../../components/common/ErrorState';
import { StatusBadge } from '../../components/common/StatusBadge';

import './AdminDashboardPage.css';

interface PendingVenue {
  id: string;
  name: string;
  address: string;
  createdAt: string;
  owner: {
    id: string;
    fullName: string;
    email: string;
  };
}

function formatMoney(value: number | string | null | undefined) {
  const amount = Number(value ?? 0);

  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

function formatDate(value: string | null | undefined) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

export function AdminDashboardPage() {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [pendingVenues, setPendingVenues] = useState<PendingVenue[]>([]);
  const [pendingVenuesError, setPendingVenuesError] = useState('');

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      setPendingVenuesError('');

      const [dashboardResult, venuesResult] = await Promise.allSettled([
        fetchAdminDashboard(),
        api.get<PendingVenue[]>('/venues/pending'),
      ]);

      if (dashboardResult.status === 'fulfilled') {
        setData(dashboardResult.value);
      } else {
        throw dashboardResult.reason;
      }

      if (venuesResult.status === 'fulfilled') {
        setPendingVenues(venuesResult.value.data);
      } else {
        console.error(
          'Không thể tải danh sách sân chờ duyệt:',
          venuesResult.reason,
        );

        setPendingVenuesError(
          'Không thể tải danh sách sân chờ duyệt.',
        );
      }
    } catch (err) {
      console.error('Không thể tải Admin Dashboard:', err);
      setError('Không thể tải dữ liệu tổng quan. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (loading) {
    return (
      <main className="admin-overview-page">
        <LoadingState />
      </main>
    );
  }

  if (error) {
    return (
      <main className="admin-overview-page">
        <ErrorState message={error} />

        <button
          type="button"
          className="admin-overview-retry"
          onClick={() => void loadData()}
        >
          Thử tải lại
        </button>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="admin-overview-page">
        <div className="admin-overview-empty">
          Chưa có dữ liệu tổng quan.
        </div>
      </main>
    );
  }

  // Thống kê toàn hệ thống dành cho Admin
  const stats = [
    {
      label: 'Tổng người dùng',
      value: (data.totalUsers ?? 0).toLocaleString('vi-VN'),
      icon: '👥',
      color: 'blue',
      description: 'Tài khoản trên hệ thống',
    },
    {
      label: 'Sân chờ duyệt',
      value: pendingVenues.length.toLocaleString('vi-VN'),
      icon: '⏳',
      color: 'orange',
      description: 'Địa điểm cần Admin phê duyệt',
    },
    {
      label: 'Tổng địa điểm',
      value: (data.totalVenues ?? 0).toLocaleString('vi-VN'),
      icon: '🏟️',
      color: 'purple',
      description: 'Địa điểm trên toàn hệ thống',
    },
    {
      label: 'Tổng số sân con',
      value: (data.totalCourts ?? 0).toLocaleString('vi-VN'),
      icon: '⚽',
      color: 'teal',
      description: 'Sân thể thao đang được quản lý',
    },
    {
      label: 'Tổng lượt đặt sân',
      value: (data.totalBookings ?? 0).toLocaleString('vi-VN'),
      icon: '📅',
      color: 'green',
      description: 'Tất cả lượt đặt trên hệ thống',
    },
    {
      label: 'Đặt sân hoàn tất',
      value: (data.completedBookings ?? 0).toLocaleString('vi-VN'),
      icon: '✅',
      color: 'cyan',
      description: 'Các lượt đặt đã hoàn thành',
    },
    {
      label: 'Tổng doanh thu',
      value: formatMoney(data.totalRevenue),
      icon: '💰',
      color: 'pink',
      description: 'Doanh thu toàn hệ thống',
    },
    {
      label: 'Khiếu nại đang mở',
      value: (data.openComplaints ?? 0).toLocaleString('vi-VN'),
      icon: '📩',
      color: 'red',
      description: 'Cần quản trị viên xử lý',
    },
  ];

  return (
    <main className="admin-overview-page">
      {/* PAGE HEADER */}
      <section className="admin-overview-header">
        <div>
          <span className="admin-overview-eyebrow">
            ADMINISTRATION
          </span>

          <h1>Tổng quan hệ thống</h1>

          <p>
            Theo dõi người dùng, địa điểm, hoạt động đặt sân
            và tình hình vận hành toàn nền tảng.
          </p>
        </div>

        <button
          type="button"
          className="admin-overview-refresh"
          onClick={() => void loadData()}
        >
          <span>↻</span>
          Làm mới dữ liệu
        </button>
      </section>

      {/* STATISTICS */}
      <section className="admin-overview-stats">
        {stats.map((stat) => (
          <article
            className="admin-overview-stat-card"
            key={stat.label}
          >
            <div className="admin-overview-stat-top">
              <span className="admin-overview-stat-label">
                {stat.label}
              </span>

              <span
                className={`admin-overview-stat-icon ${stat.color}`}
              >
                {stat.icon}
              </span>
            </div>

            <strong className="admin-overview-stat-value">
              {stat.value}
            </strong>

            <p>{stat.description}</p>
          </article>
        ))}
      </section>

      {/* QUICK LINKS */}
      <section className="admin-overview-quick-links">
        <Link
          to="/reports/revenue"
          className="admin-overview-link-card"
        >
          <span className="admin-overview-link-icon revenue">
            📊
          </span>

          <span className="admin-overview-link-content">
            <strong>Báo cáo doanh thu</strong>
            <small>
              Xem thống kê doanh thu toàn hệ thống
            </small>
          </span>

          <span className="admin-overview-arrow">→</span>
        </Link>

        <Link
          to="/admin/complaints"
          className="admin-overview-link-card"
        >
          <span className="admin-overview-link-icon complaint">
            📨
          </span>

          <span className="admin-overview-link-content">
            <strong>Quản lý khiếu nại</strong>
            <small>
              Kiểm tra và xử lý phản ánh từ người dùng
            </small>
          </span>

          <span className="admin-overview-arrow">→</span>
        </Link>
      </section>

      {/* PENDING VENUES */}
      <section className="admin-overview-panel">
        <div className="admin-overview-panel-header">
          <div>
            <div className="admin-overview-panel-title">
              <span className="admin-overview-section-icon orange">
                🏟️
              </span>

              <h2>Sân đang chờ duyệt</h2>
            </div>

            <p>
              Có {pendingVenues.length} địa điểm đang chờ
              quản trị viên phê duyệt.
            </p>
          </div>

          <Link
            to="/admin/venues/pending"
            className="admin-overview-view-all"
          >
            Xem tất cả →
          </Link>
        </div>

        {pendingVenuesError ? (
          <div className="admin-overview-error">
            <span>{pendingVenuesError}</span>

            <button
              type="button"
              onClick={() => void loadData()}
            >
              Thử lại
            </button>
          </div>
        ) : (
          <div className="admin-overview-table-wrap">
            <table className="admin-overview-table">
              <thead>
                <tr>
                  <th>Tên địa điểm</th>
                  <th>Địa chỉ</th>
                  <th>Chủ sân</th>
                  <th>Email</th>
                  <th>Ngày gửi</th>
                  <th>Thao tác</th>
                </tr>
              </thead>

              <tbody>
                {pendingVenues.length > 0 ? (
                  pendingVenues.slice(0, 5).map((venue) => (
                    <tr key={venue.id}>
                      <td>
                        <strong className="admin-overview-venue-name">
                          {venue.name}
                        </strong>
                      </td>

                      <td>
                        <span className="admin-overview-address">
                          {venue.address || '—'}
                        </span>
                      </td>

                      <td>
                        {venue.owner?.fullName ?? '—'}
                      </td>

                      <td>
                        {venue.owner?.email ?? '—'}
                      </td>

                      <td>{formatDate(venue.createdAt)}</td>

                      <td>
                        <Link
                          to="/admin/venues/pending"
                          className="admin-overview-review-link"
                        >
                          Xem và duyệt →
                        </Link>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={6}
                      className="admin-overview-no-data"
                    >
                      <span>🎉</span>
                      <p>
                        Hiện không có địa điểm nào đang chờ duyệt.
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* RECENT BOOKINGS AND COMPLAINTS */}
      <section className="admin-overview-content-grid">
        {/* RECENT BOOKINGS */}
        <article className="admin-overview-panel">
          <div className="admin-overview-panel-header">
            <div>
              <div className="admin-overview-panel-title">
                <span className="admin-overview-section-icon blue">
                  📅
                </span>

                <h2>Đặt sân gần đây</h2>
              </div>

              <p>
                Các lượt đặt sân mới nhất trên hệ thống
              </p>
            </div>

            <Link
              to="/admin/bookings"
              className="admin-overview-view-all"
            >
              Xem thêm →
            </Link>
          </div>

          <div className="admin-overview-table-wrap">
            <table className="admin-overview-table">
              <thead>
                <tr>
                  <th>Mã đặt sân</th>
                  <th>Khách hàng</th>
                  <th>Sân</th>
                  <th>Ngày tạo</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>

              <tbody>
                {(data.recentBookings ?? []).length > 0 ? (
                  data.recentBookings.map((booking) => (
                    <tr key={booking.id}>
                      <td className="admin-overview-id">
                        #{booking.id}
                      </td>

                      <td>
                        {booking.user?.fullName ?? 'Khách hàng'}
                      </td>

                      <td>
                        {booking.court?.name ?? '—'}
                      </td>

                      <td>{formatDate(booking.createdAt)}</td>

                      <td>
                        <StatusBadge
                          status={booking.status}
                          type="booking"
                        />
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={5}
                      className="admin-overview-no-data"
                    >
                      Chưa có lượt đặt sân nào.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </article>

        {/* RECENT COMPLAINTS */}
        <article className="admin-overview-panel">
          <div className="admin-overview-panel-header">
            <div>
              <div className="admin-overview-panel-title">
                <span className="admin-overview-section-icon red">
                  📨
                </span>

                <h2>Khiếu nại gần đây</h2>
              </div>

              <p>
                Các phản ánh mới nhất từ người dùng
              </p>
            </div>

            <Link
              to="/admin/complaints"
              className="admin-overview-view-all"
            >
              Xem thêm →
            </Link>
          </div>

          <div className="admin-overview-table-wrap">
            <table className="admin-overview-table">
              <thead>
                <tr>
                  <th>Mã</th>
                  <th>Người gửi</th>
                  <th>Tiêu đề</th>
                  <th>Ngày gửi</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>

              <tbody>
                {(data.recentComplaints ?? []).length > 0 ? (
                  data.recentComplaints.map((complaint) => (
                    <tr key={complaint.id}>
                      <td className="admin-overview-id">
                        #{complaint.id}
                      </td>

                      <td>
                        {complaint.complainant?.fullName ??
                          'Người dùng'}
                      </td>

                      <td>
                        {complaint.subject ?? '—'}
                      </td>

                      <td>{formatDate(complaint.createdAt)}</td>

                      <td>
                        <StatusBadge
                          status={complaint.status}
                          type="complaint"
                        />
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={5}
                      className="admin-overview-no-data"
                    >
                      Chưa có khiếu nại nào.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </article>
      </section>

      {/* FOOTER */}
      <footer className="admin-overview-footer">
        Hệ thống quản trị đặt sân thể thao
      </footer>
    </main>
  );
}
