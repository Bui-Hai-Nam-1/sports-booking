
import { createBrowserRouter } from 'react-router-dom';
import { AdminVenueApprovalPage } from '../pages/admin/AdminVenueApprovalPage';
import { AppLayout } from '../layouts/AppLayout';
import { AdminLayout } from '../layouts/AdminLayout';
import { OwnerDashboardPage } from '../pages/dashboard/OwnerDashboardPage';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { Navigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import type { RootState } from '../store';
import { HomePage } from '../pages/HomePage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { ProfilePage } from '../pages/ProfilePage';
import { CourtManagementPage } from '../pages/owner/CourtManagementPage';
import { AdminClosureRequestsPage } from '../pages/admin/AdminClosureRequestsPage';
import { AdminRefundsPage } from '../pages/admin/AdminRefundsPage';

import { AdminUsersPage } from '../pages/AdminUsersPage';
import { AdminUserDetailPage } from '../pages/AdminUserDetailPage';
import { AdminDashboardPage } from '../pages/dashboard/AdminDashboardPage';
import { AdminComplaintsPage } from '../pages/admin/AdminComplaintsPage';
import { OwnerApprovalPage } from '../pages/OwnerApprovalPage';
import { MockPaymentPage } from '../pages/MockPaymentPage';
import { AdminBookingsPage } from '../pages/admin/AdminBookingsPage';

import { ForgotPasswordPage } from '../pages/ForgotPasswordPage';
import { ResetPasswordPage } from '../pages/ResetPasswordPage';

import { BookingSearchPage } from '../pages/BookingSearchPage';
import { MyBookingsPage } from '../pages/bookings/MyBookingsPage';
import { BookingDetailPage } from '../pages/bookings/BookingDetailPage';
import { MyComplaintsPage } from '../pages/complaints/MyComplaintsPage';

import { VenueManagementPage } from '../pages/VenueManagementPage';
import { VenueCreatePage } from '../pages/owner/VenueCreatePage';
import { VenueEditPage } from '../pages/owner/VenueEditPage';

import { OwnerBookingsPage } from '../pages/owner/OwnerBookingsPage';

import { RevenueReportPage } from '../pages/reports/RevenueReportPage';

function HomeRoute() {
  const user = useSelector((state: RootState) => state.auth.user);

  if (user?.role === 'OWNER') {
    return <Navigate to="/owner/dashboard" replace />;
  }

  if (user?.role === 'ADMIN') {
    return <Navigate to="/admin/dashboard" replace />;
  }

  return <HomePage />;
}
export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    errorElement: <NotFoundPage />,

    children: [
      // Trang công khai
      {
        index: true,
        element: <HomeRoute />,
      },
      {
        path: 'login',
        element: <LoginPage />,
      },
      {
        path: 'register',
        element: <RegisterPage />,
      },
      {
        path: 'forgot-password',
        element: <ForgotPasswordPage />,
      },
      {
        path: 'reset-password',
        element: <ResetPasswordPage />,
      },
      {
        path: 'bookings',
        element: <BookingSearchPage />,
      },

      // Tài khoản
      {
        path: 'profile',
        element: (
          <ProtectedRoute>
            <ProfilePage />
          </ProtectedRoute>
        ),
      },
      {
  path: 'payment/:bookingId',
  element: (
    <ProtectedRoute allowedRoles={['CUSTOMER']}>
      <MockPaymentPage />
    </ProtectedRoute>
  ),
},
      {
        path: 'customer/account',
        element: (
          <ProtectedRoute allowedRoles={['CUSTOMER']}>
            <div>Trang tài khoản khách hàng</div>
          </ProtectedRoute>
        ),
      },

      // Đặt sân
      {
        path: 'my/bookings',
        element: (
          <ProtectedRoute allowedRoles={['CUSTOMER', 'OWNER', 'ADMIN']}>
            <MyBookingsPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'my/bookings/:id',
        element: (
          <ProtectedRoute allowedRoles={['CUSTOMER', 'OWNER', 'ADMIN']}>
            <BookingDetailPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'complaints/me',
        element: (
          <ProtectedRoute allowedRoles={['CUSTOMER', 'OWNER', 'ADMIN']}>
            <MyComplaintsPage />
          </ProtectedRoute>
        ),
      },

      // Khu vực chủ sân
      {
        path: 'owner/dashboard',
        element: (
          <ProtectedRoute allowedRoles={['OWNER', 'ADMIN']}>
            <OwnerDashboardPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'owner/bookings',
        element: (
          <ProtectedRoute allowedRoles={['OWNER', 'ADMIN']}>
            <OwnerBookingsPage />
          </ProtectedRoute>
        ),
      },

      // Quản lý sân
      {
  path: 'owner/venues/:venueId/courts',
  element: (
    <ProtectedRoute allowedRoles={['OWNER', 'ADMIN']}>
      <CourtManagementPage />
    </ProtectedRoute>
  ),
},
      {
        path: 'owner/venues',
        element: (
          <ProtectedRoute allowedRoles={['OWNER', 'ADMIN']}>
            <VenueManagementPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'owner/venues/new',
        element: (
          <ProtectedRoute allowedRoles={['OWNER', 'ADMIN']}>
            <VenueCreatePage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'owner/venues/:id/edit',
        element: (
          <ProtectedRoute allowedRoles={['OWNER', 'ADMIN']}>
            <VenueEditPage />
          </ProtectedRoute>
        ),
      },

      // Duyệt sân
      {
        path: 'owner/approval',
        element: (
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <OwnerApprovalPage />
          </ProtectedRoute>
        ),
      },

      // Báo cáo doanh thu
      {
        path: 'reports/revenue',
        element: (
          <ProtectedRoute allowedRoles={['OWNER', 'ADMIN']}>
            <RevenueReportPage />
          </ProtectedRoute>
        ),
      },

      // Khu vực quản trị
      {
        path: 'admin',
        element: (
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <AdminLayout />
          </ProtectedRoute>
        ),
        children: [
          {
            path: 'dashboard',
            element: <AdminDashboardPage />,
          },
          {
            path: 'bookings',
            element: <AdminBookingsPage />,
          },
          {
            path: 'users',
            element: <AdminUsersPage />,
          },
          {
            path: 'users/:id',
            element: <AdminUserDetailPage />,
          },
          {
            path: 'complaints',
            element: <AdminComplaintsPage />,
          },
          {
            path: 'venues/pending',
            element: <AdminVenueApprovalPage />,
          },
          {
            path: 'closure-requests',
            element: <AdminClosureRequestsPage />,
          },
          {
            path: 'refunds',
            element: <AdminRefundsPage />,
          },
        ],
      },

      // Không tìm thấy trang
      {
        path: '*',
        element: <NotFoundPage />,
      },

    ],
  },
]);
