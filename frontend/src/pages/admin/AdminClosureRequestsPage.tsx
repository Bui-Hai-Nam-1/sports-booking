
import { useEffect, useState } from 'react';
import {
  fetchClosureRequests,
  reviewClosureRequest,
} from '../../features/closures/api';
import type {
  CourtClosureRequest,
  ClosureStatus,
} from '../../features/closures/api';
import './AdminClosureRequestsPage.css';

const closureStatusLabels: Record<ClosureStatus, string> = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Đã từ chối',
};

export function AdminClosureRequestsPage() {
  const [items, setItems] = useState<CourtClosureRequest[]>([]);
  const [status, setStatus] = useState<ClosureStatus | ''>('PENDING');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [actionId, setActionId] = useState<string | null>(null);

  async function loadData() {
    setLoading(true);
    setError('');

    try {
      const data = await fetchClosureRequests(status || undefined);
      setItems(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không tải được dữ liệu',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, [status]);

  async function handleReview(
    item: CourtClosureRequest,
    newStatus: 'APPROVED' | 'REJECTED',
  ) {
    const action = newStatus === 'APPROVED' ? 'duyệt' : 'từ chối';

    if (!window.confirm(`Bạn có chắc muốn ${action} yêu cầu này?`)) {
      return;
    }

    const adminNote = window.prompt(
      'Nhập ghi chú của ADMIN (có thể để trống):',
    );

    if (adminNote === null) return;

    setActionId(item.id);
    setError('');

    try {
      await reviewClosureRequest(item.id, {
        status: newStatus,
        adminNote: adminNote.trim() || undefined,
      });

      await loadData();
      window.alert(`Đã ${action} yêu cầu thành công.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không xử lý được yêu cầu',
      );
    } finally {
      setActionId(null);
    }
  }

  function formatDate(value: string) {
    return new Date(value).toLocaleString('vi-VN');
  }

  return (
    <section className="admin-closures-page">
      {/* Header */}
      <div className="page-header">
        <div>
          <div className="closure-heading-label">
            QUẢN LÝ HỆ THỐNG
          </div>
          <h1>Quản lý yêu cầu đóng sân</h1>
          <p>
            Kiểm tra và xử lý các yêu cầu đóng sân từ chủ sân.
          </p>
        </div>

        <div className="closure-header-icon">
          <span>▦</span>
        </div>
      </div>

      {/* Main card */}
      <div className="closure-card">
        {/* Toolbar */}
        <div className="closure-toolbar">
          <div className="closure-toolbar-title">
            <h2>Danh sách yêu cầu</h2>
            <p>Theo dõi và xét duyệt yêu cầu từ chủ sân</p>
          </div>

          <div className="closure-filter">
            <label htmlFor="closure-status">Trạng thái</label>
            <select
              id="closure-status"
              className="form-select"
              value={status}
              onChange={(e) =>
                setStatus(e.target.value as ClosureStatus | '')
              }
            >
              <option value="">Tất cả</option>
              <option value="PENDING">Chờ duyệt</option>
              <option value="APPROVED">Đã duyệt</option>
              <option value="REJECTED">Đã từ chối</option>
            </select>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="closure-error" role="alert">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadData()}
            >
              Thử lại
            </button>
          </div>
        )}

        {/* Loading */}
        {loading ? (
          <div className="closure-state">
            <div className="closure-spinner" />
            <p>Đang tải danh sách yêu cầu...</p>
          </div>
        ) : items.length === 0 ? (
          <div className="closure-state">
            <div className="closure-empty-icon">▦</div>
            <h3>Chưa có yêu cầu đóng sân</h3>
            <p>Không tìm thấy yêu cầu nào với trạng thái đã chọn.</p>
          </div>
        ) : (
          <>
            <div className="closure-result-count">
              Hiển thị <strong>{items.length}</strong> yêu cầu
            </div>

            <div className="closure-table-wrapper">
              <table className="data-table closure-table">
                <thead>
                  <tr>
                    <th>Sân</th>
                    <th>Cơ sở</th>
                    <th>Chủ sân</th>
                    <th>Lý do</th>
                    <th>Ngày gửi</th>
                    <th>Trạng thái</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>

                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      {/* Court */}
                      <td>
                        <div className="closure-court">
                          <strong>{item.court?.name || 'Không rõ'}</strong>
                        </div>
                      </td>

                      {/* Venue */}
                      <td>
                        <div className="closure-venue">
                          {item.court?.venue?.name || 'Không rõ'}
                        </div>
                      </td>

                      {/* Owner */}
                      <td>
                        <div className="closure-owner">
                          {item.court?.venue?.owner?.fullName ||
                            item.requestedBy?.fullName ||
                            'Không rõ'}
                        </div>
                      </td>

                      {/* Reason */}
                      <td>
                        <div className="closure-reason">
                          {item.reason || 'Không có lý do'}
                        </div>
                      </td>

                      {/* Created date */}
                      <td>
                        <div className="closure-date">
                          {formatDate(item.createdAt)}
                        </div>
                      </td>

                      {/* Status */}
                      <td>
                        <span
                          className={`closure-status closure-${item.status.toLowerCase()}`}
                        >
                          <span className="closure-status-dot" />
                          {closureStatusLabels[item.status]}
                        </span>
                      </td>

                      {/* Actions */}
                      <td>
                        {item.status === 'PENDING' ? (
                          <div className="closure-actions">
                            <button
                              type="button"
                              className="closure-btn-approve"
                              disabled={actionId === item.id}
                              onClick={() =>
                                handleReview(item, 'APPROVED')
                              }
                            >
                              {actionId === item.id
                                ? 'Đang xử lý...'
                                : 'Duyệt'}
                            </button>

                            <button
                              type="button"
                              className="closure-btn-reject"
                              disabled={actionId === item.id}
                              onClick={() =>
                                handleReview(item, 'REJECTED')
                              }
                            >
                              Từ chối
                            </button>
                          </div>
                        ) : (
                          <span className="closure-done">
                            Đã xử lý
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
