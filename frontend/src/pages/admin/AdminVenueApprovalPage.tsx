
import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import api from '../../lib/api';
import './AdminVenueApprovalPage.css';
interface PendingVenue {
  id: string;
  name: string;
  address: string;
  description: string | null;
  sportTypes: string[];
  imageUrls: string[];
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  owner: {
    id: string;
    fullName: string;
    email: string;
  };
}

export function AdminVenueApprovalPage() {
  const [venues, setVenues] = useState<PendingVenue[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const fetchPendingVenues = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const response = await api.get<PendingVenue[]>('/venues/pending');
      setVenues(response.data);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.message ||
          'Không thể tải danh sách sân chờ duyệt.',
        );
      } else {
        setError('Không thể kết nối đến máy chủ.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPendingVenues();
  }, [fetchPendingVenues]);

  const handleApproval = async (
    venue: PendingVenue,
    status: 'APPROVED' | 'REJECTED',
  ) => {
    const action = status === 'APPROVED' ? 'duyệt' : 'từ chối';

    if (!window.confirm(`Bạn có chắc muốn ${action} cụm sân "${venue.name}"?`)) {
      return;
    }

    setUpdatingId(venue.id);
    setError('');
    setMessage('');

    try {
      await api.patch(`/venues/${venue.id}/approval`, { status });

      setMessage(
        status === 'APPROVED'
          ? `Đã duyệt cụm sân "${venue.name}".`
          : `Đã từ chối cụm sân "${venue.name}".`,
      );

      setVenues((previous) =>
        previous.filter((item) => item.id !== venue.id),
      );
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.message ||
          'Không thể cập nhật trạng thái cụm sân.',
        );
      } else {
        setError('Có lỗi xảy ra. Vui lòng thử lại.');
      }
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <main className="admin-venue-approval">
      <header className="admin-venue-approval__header">
        <div>
          <span className="admin-venue-approval__eyebrow">
            QUẢN TRỊ HỆ THỐNG
          </span>
          <h1>Duyệt cụm sân</h1>
          <p>
            Kiểm tra thông tin các cụm sân do chủ sân đăng ký
            trước khi hiển thị trên hệ thống.
          </p>
        </div>

        <button
          type="button"
          className="admin-venue-approval__refresh"
          onClick={() => void fetchPendingVenues()}
          disabled={loading}
        >
          ↻ Làm mới
        </button>
      </header>

      <div className="admin-venue-approval__summary">
        <span>Đang chờ duyệt</span>
        <strong>{venues.length}</strong>
      </div>

      {message && (
        <div className="admin-venue-approval__message success">
          {message}
        </div>
      )}

      {error && (
        <div className="admin-venue-approval__message error">
          {error}
          <button type="button" onClick={() => void fetchPendingVenues()}>
            Thử lại
          </button>
        </div>
      )}

      {loading ? (
        <div className="admin-venue-approval__empty">
          Đang tải danh sách cụm sân...
        </div>
      ) : venues.length === 0 ? (
        <div className="admin-venue-approval__empty">
          <span>✓</span>
          <h2>Không có cụm sân chờ duyệt</h2>
          <p>Các yêu cầu đăng ký cụm sân mới sẽ xuất hiện tại đây.</p>
        </div>
      ) : (
        <section className="admin-venue-approval__list">
          {venues.map((venue) => (
            <article
              className="admin-venue-approval__card"
              key={venue.id}
            >
              <div className="admin-venue-approval__image">
                {venue.imageUrls?.[0] ? (
                  <img src={venue.imageUrls[0]} alt={venue.name} />
                ) : (
                  <span>🏟️</span>
                )}
              </div>

              <div className="admin-venue-approval__details">
                <div className="admin-venue-approval__title-row">
                  <h2>{venue.name}</h2>
                  <span className="admin-venue-approval__pending">
                    Chờ duyệt
                  </span>
                </div>

                <p>
                  <strong>Địa chỉ:</strong> {venue.address}
                </p>

                <p>
                  <strong>Chủ sân:</strong>{' '}
                  {venue.owner?.fullName || 'Chưa có thông tin'}
                </p>

                <p>
                  <strong>Email:</strong>{' '}
                  {venue.owner?.email || '—'}
                </p>

                <p>
                  <strong>Môn thể thao:</strong>{' '}
                  {venue.sportTypes?.length
                    ? venue.sportTypes.join(', ')
                    : 'Chưa cập nhật'}
                </p>

                {venue.description && (
                  <p className="admin-venue-approval__description">
                    {venue.description}
                  </p>
                )}

                <small>
                  Ngày đăng ký:{' '}
                  {new Date(venue.createdAt).toLocaleString('vi-VN')}
                </small>

                <div className="admin-venue-approval__actions">
                  <button
                    type="button"
                    className="approve"
                    disabled={updatingId === venue.id}
                    onClick={() => void handleApproval(venue, 'APPROVED')}
                  >
                    {updatingId === venue.id ? 'Đang xử lý...' : '✓ Duyệt sân'}
                  </button>

                  <button
                    type="button"
                    className="reject"
                    disabled={updatingId === venue.id}
                    onClick={() => void handleApproval(venue, 'REJECTED')}
                  >
                    Từ chối
                  </button>
                </div>
              </div>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
