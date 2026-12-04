
import { Link, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState, AppDispatch } from '../store';
import { logout } from '../features/auth/authSlice';
import './AppLayout.css';

export function AppLayout() {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const location = useLocation();

  const user = useSelector((state: RootState) => state.auth.user);

  const isAuthPage =
    location.pathname === '/login' ||
    location.pathname === '/register';

  const isAdminPage = location.pathname.startsWith('/admin');

  function handleLogout() {
    dispatch(logout());
    navigate('/login', { replace: true });
  }

  return (
    <div className="app-shell">
      {!isAuthPage && !isAdminPage && (
        <header className="site-header">
          <Link className="brand" to="/">
            Sports Booking
          </Link>

<nav className="site-nav" aria-label="Điều hướng chính">
  {user?.role === 'CUSTOMER' && (
    <>
      <Link to="/">Trang chủ</Link>
      <Link to="/bookings">Tìm sân</Link>
      <Link to="/my/bookings">Đặt sân của tôi</Link>
      <Link to="/profile">Hồ sơ</Link>
    </>
  )}

  {user?.role === 'OWNER' && (
    <>
      <Link to="/owner/dashboard">Tổng quan</Link>
      <Link to="/owner/venues">Quản lý sân</Link>
      <Link to="/owner/venues/new">Đăng ký sân</Link>
      <Link to="/owner/bookings">Quản lý đặt sân</Link>
      <Link to="/reports/revenue">Doanh thu</Link>
      <Link to="/profile">Hồ sơ</Link>
    </>
  )}

  {user?.role === 'ADMIN' && (
    <>
      <Link to="/admin/dashboard">Quản trị</Link>
      <Link to="/profile">Hồ sơ</Link>
    </>
  )}

  {!user && (
    <>
      <Link to="/">Trang chủ</Link>
      <Link to="/bookings">Tìm sân</Link>
      <Link to="/login">Đăng nhập</Link>
      <Link to="/register">Đăng ký</Link>
    </>
  )}

  {user && (
    <>
      <span className="header-user">
        {user.fullName} ({user.role})
      </span>

      <button type="button" onClick={handleLogout}>
        Đăng xuất
      </button>
    </>
  )}
</nav>
        </header>
      )}

      <main className={isAuthPage || isAdminPage ? '' : 'container'}>
        <Outlet />
      </main>

      {!isAuthPage && !isAdminPage && (
        <footer className="site-footer">
          © {new Date().getFullYear()} Sports Booking
        </footer>
      )}
    </div>
  );
}
