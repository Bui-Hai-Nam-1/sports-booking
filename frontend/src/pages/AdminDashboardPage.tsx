
import { useEffect, useState } from 'react';
import axios from 'axios';
import api from '../lib/api';
import type { UserRole } from '../features/auth/authSlice';
import { Link } from 'react-router-dom';
import './AdminDashboardPage.css';

interface AdminUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

interface UserStats {
  totalUsers: number;
  customers: number;
  owners: number;
  admins: number;
  activeUsers: number;
  inactiveUsers: number;
}

const formatNumber = (value: number) =>
  value.toLocaleString('vi-VN');

const formatDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Không xác định';

  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

export function AdminDashboardPage() {
  const [stats, setStats] = useState<UserStats | null>(null);
  const [recentUsers, setRecentUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function fetchDashboard() {
      try {
        setLoading(true);
        setError('');

        const response = await api.get<AdminUser[]>('/users');

        if (cancelled) return;

        const users = response.data;

        setStats({
          totalUsers: users.length,
          customers: users.filter((u) => u.role === 'CUSTOMER').length,
          owners: users.filter((u) => u.role === 'OWNER').length,
          admins: users.filter((u) => u.role === 'ADMIN').length,
          activeUsers: users.filter((u) => u.isActive).length,
          inactiveUsers: users.filter((u) => !u.isActive).length,
        });

        setRecentUsers(
          [...users]
            .sort(
              (a, b) =>
                new Date(b.createdAt).getTime() -
                new Date(a.createdAt).getTime(),
            )
            .slice(0, 5),
        );
      } catch (err) {
        if (!cancelled) {
          setError(
            axios.isAxiosError(err)
              ? err.response?.data?.message ||
                  'Không thể tải dữ liệu Dashboard.'
              : 'Có lỗi xảy ra khi tải Dashboard.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void fetchDashboard();

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="admin-dashboard-loading">
        <span className="admin-dashboard-spinner" />
        <p>Đang tải tổng quan hệ thống...</p>
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="admin-dashboard-error">
        <div className="admin-dashboard-error-icon">!</div>
        <h2>Không thể tải Dashboard</h2>
        <p>{error || 'Không có dữ liệu.'}</p>
        <button onClick={() => window.location.reload()}>
          Thử lại
        </button>
      </div>
    );
  }

  const cards = [
    {
      title: 'Tổng người dùng',
      value: stats.totalUsers,
      icon: '♙',
      color: 'blue',
      description: 'Tất cả tài khoản hệ thống',
    },
    {
      title: 'Khách hàng',
      value: stats.customers,
      icon: '♧',
      color: 'green',
      description: 'Tài khoản khách đặt sân',
    },
    {
      title: 'Chủ sân',
      value: stats.owners,
      icon: '⌂',
      color: 'purple',
      description: 'Tài khoản quản lý sân',
    },
    {
      title: 'Tài khoản bị khóa',
      value: stats.inactiveUsers,
      icon: '!',
      color: 'orange',
      description: 'Tài khoản không hoạt động',
    },
  ];

  const customerPercent = stats.totalUsers
    ? (stats.customers / stats.totalUsers) * 100
    : 0;

  const ownerPercent = stats.totalUsers
    ? (stats.owners / stats.totalUsers) * 100
    : 0;

  const adminPercent = stats.totalUsers
    ? (stats.admins / stats.totalUsers) * 100
    : 0;

  return (
    <main className="admin-dashboard">
      <header className="admin-dashboard-header">
        <div>
          <span className="admin-dashboard-eyebrow">
            SPORTS BOOKING / ADMINISTRATION
          </span>
          <h1>Dashboard quản trị</h1>
          <p>
            Xin chào quản trị viên! Đây là tổng quan hoạt động
            tài khoản của hệ thống.
          </p>
        </div>

        <Link
          to="/admin/users"
          className="admin-dashboard-primary-button"
        >
          <span>Quản lý người dùng</span>
          <span>→</span>
        </Link>
      </header>

      <section className="admin-dashboard-stats">
        {cards.map((card) => (
          <article className="admin-stat-card" key={card.title}>
            <div className={`admin-stat-icon ${card.color}`}>
              {card.icon}
            </div>

            <div className="admin-stat-content">
              <span className="admin-stat-title">{card.title}</span>
              <strong>{formatNumber(card.value)}</strong>
              <small>{card.description}</small>
            </div>
          </article>
        ))}
      </section>

      <section className="admin-dashboard-grid">
        <article className="admin-dashboard-panel">
          <div className="admin-panel-heading">
            <div>
              <h2>Phân bố tài khoản</h2>
              <p>Thống kê người dùng theo vai trò</p>
            </div>
            <span className="admin-panel-icon">◉</span>
          </div>

          <div className="admin-role-list">
            <div className="admin-role-item">
              <div className="admin-role-label">
                <span>
                  <i className="admin-role-dot blue" />
                  Khách hàng
                </span>
                <strong>{formatNumber(stats.customers)}</strong>
              </div>
              <div className="admin-progress">
                <span
                  className="blue"
                  style={{ width: `${customerPercent}%` }}
                />
              </div>
              <small>{customerPercent.toFixed(1)}% tổng tài khoản</small>
            </div>

            <div className="admin-role-item">
              <div className="admin-role-label">
                <span>
                  <i className="admin-role-dot purple" />
                  Chủ sân
                </span>
                <strong>{formatNumber(stats.owners)}</strong>
              </div>
              <div className="admin-progress">
                <span
                  className="purple"
                  style={{ width: `${ownerPercent}%` }}
                />
              </div>
              <small>{ownerPercent.toFixed(1)}% tổng tài khoản</small>
            </div>

            <div className="admin-role-item">
              <div className="admin-role-label">
                <span>
                  <i className="admin-role-dot orange" />
                  Quản trị viên
                </span>
                <strong>{formatNumber(stats.admins)}</strong>
              </div>
              <div className="admin-progress">
                <span
                  className="orange"
                  style={{ width: `${adminPercent}%` }}
                />
              </div>
              <small>{adminPercent.toFixed(1)}% tổng tài khoản</small>
            </div>
          </div>
        </article>

        <article className="admin-dashboard-panel">
          <div className="admin-panel-heading">
            <div>
              <h2>Trạng thái tài khoản</h2>
              <p>Tình trạng hoạt động hiện tại</p>
            </div>
            <span className="admin-panel-icon">◷</span>
          </div>

          <div className="admin-account-summary">
            <div className="admin-account-item active">
              <div className="admin-account-symbol">✓</div>
              <div>
                <span>Đang hoạt động</span>
                <strong>{formatNumber(stats.activeUsers)}</strong>
              </div>
            </div>

            <div className="admin-account-item inactive">
              <div className="admin-account-symbol">!</div>
              <div>
                <span>Đã khóa</span>
                <strong>{formatNumber(stats.inactiveUsers)}</strong>
              </div>
            </div>
          </div>

          <div className="admin-account-total">
            <span>Tổng tài khoản</span>
            <strong>{formatNumber(stats.totalUsers)}</strong>
          </div>
        </article>
      </section>

      <section className="admin-dashboard-panel admin-recent-panel">
        <div className="admin-panel-heading admin-recent-heading">
          <div>
            <h2>Người dùng mới nhất</h2>
            <p>5 tài khoản được tạo gần đây</p>
          </div>

          <Link to="/admin/users" className="admin-view-all">
            Xem tất cả người dùng →
          </Link>
        </div>

        {recentUsers.length === 0 ? (
          <div className="admin-empty-state">
            <span>♙</span>
            <p>Chưa có người dùng nào.</p>
          </div>
        ) : (
          <div className="admin-table-wrapper">
            <table className="admin-users-table">
              <thead>
                <tr>
                  <th>Người dùng</th>
                  <th>Email</th>
                  <th>Vai trò</th>
                  <th>Ngày tham gia</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>

              <tbody>
                {recentUsers.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <div className="admin-user-cell">
                        <div className="admin-user-avatar">
                          {user.fullName?.charAt(0).toUpperCase() || '?'}
                        </div>
                        <strong>{user.fullName}</strong>
                      </div>
                    </td>

                    <td className="admin-user-email">{user.email}</td>

                    <td>
                      <span className={`admin-role-badge ${user.role.toLowerCase()}`}>
                        {user.role === 'CUSTOMER'
                          ? 'Khách hàng'
                          : user.role === 'OWNER'
                            ? 'Chủ sân'
                            : 'Quản trị viên'}
                      </span>
                    </td>

                    <td>{formatDate(user.createdAt)}</td>

                    <td>
                      <span
                        className={`admin-status-badge ${
                          user.isActive ? 'active' : 'inactive'
                        }`}
                      >
                        <i />
                        {user.isActive ? 'Hoạt động' : 'Đã khóa'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <footer className="admin-dashboard-footer">
        <span>SPORTS BOOKING</span>
        <span>© 2026 Sports Booking. All rights reserved.</span>
      </footer>
    </main>
  );
}
