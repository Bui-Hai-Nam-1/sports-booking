
import { useEffect, useState } from 'react';
import {
  fetchRefunds,
  processRefund,
  type Refund,
  type RefundStatus,
} from '../../features/closures/api';
import './AdminRefundsPage.css';

const statusLabels: Record<RefundStatus, string> = {
  REQUESTED: 'Chờ hoàn tiền',
  PROCESSING: 'Đang xử lý',
  COMPLETED: 'Đã hoàn tiền',
  REJECTED: 'Từ chối',
};

export function AdminRefundsPage() {
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [status, setStatus] = useState<RefundStatus | ''>('REQUESTED');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);

  async function loadRefunds() {
    try {
      setLoading(true);
      setError('');
      const data = await fetchRefunds(status || undefined);
      setRefunds(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể tải danh sách hoàn tiền',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadRefunds();
  }, [status]);

  async function handleProcess(
    refund: Refund,
    result: 'COMPLETED' | 'REJECTED',
  ) {
    const message =
      result === 'COMPLETED'
        ? 'Xác nhận đã hoàn tiền cho yêu cầu này?'
        : 'Bạn có chắc muốn từ chối yêu cầu hoàn tiền này?';

    if (!window.confirm(message)) return;

    let transactionReference: string | undefined;

    if (result === 'COMPLETED') {
      transactionReference =
        window.prompt('Nhập mã giao dịch (có thể để trống):') || undefined;
    }

    try {
      setProcessingId(refund.id);

      await processRefund(refund.id, {
        status: result,
        transactionReference,
      });

      await loadRefunds();
      window.alert('Đã cập nhật yêu cầu hoàn tiền.');
    } catch (err) {
      window.alert(
        err instanceof Error
          ? err.message
          : 'Không thể xử lý yêu cầu hoàn tiền',
      );
    } finally {
      setProcessingId(null);
    }
  }

  return (
    <section className="admin-refunds-page">
      {/* Header */}
      <div className="sb-page-header">
        <div>
          <div className="refund-heading-label">
            QUẢN LÝ TÀI CHÍNH
          </div>
          <h1>Quản lý hoàn tiền</h1>
          <p>
            Theo dõi và xử lý các yêu cầu hoàn tiền do đóng sân.
          </p>
        </div>

        <div className="refund-header-icon">
          <span>₫</span>
        </div>
      </div>

      {/* Main content */}
      <div className="sb-card refund-card">
        {/* Filter */}
        <div className="refund-toolbar">
          <div className="refund-toolbar-title">
            <h2>Danh sách yêu cầu</h2>
            <p>Quản lý các yêu cầu hoàn tiền của khách hàng</p>
          </div>

          <div className="refund-filter">
            <label htmlFor="refund-status">Trạng thái</label>
            <select
              id="refund-status"
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as RefundStatus | '')
              }
            >
              <option value="">Tất cả</option>
              <option value="REQUESTED">Chờ hoàn tiền</option>
              <option value="PROCESSING">Đang xử lý</option>
              <option value="COMPLETED">Đã hoàn tiền</option>
              <option value="REJECTED">Từ chối</option>
            </select>
          </div>
        </div>

        {/* Loading */}
        {loading ? (
          <div className="refund-state">
            <div className="refund-spinner" />
            <p>Đang tải danh sách hoàn tiền...</p>
          </div>
        ) : error ? (
          <div className="refund-error" role="alert">
            <strong>Không thể tải dữ liệu</strong>
            <p>{error}</p>
            <button type="button" onClick={() => void loadRefunds()}>
              Thử lại
            </button>
          </div>
        ) : refunds.length === 0 ? (
          <div className="refund-state">
            <div className="refund-empty-icon">₫</div>
            <h3>Chưa có yêu cầu hoàn tiền</h3>
            <p>Không tìm thấy yêu cầu nào với trạng thái đã chọn.</p>
          </div>
        ) : (
          <>
            <div className="refund-result-count">
              Hiển thị <strong>{refunds.length}</strong> yêu cầu hoàn tiền
            </div>

            <div className="refund-table-wrapper">
              <table className="sb-table refund-table">
                <thead>
                  <tr>
                    <th>Khách hàng</th>
                    <th>Sân</th>
                    <th>Thời gian đặt</th>
                    <th>Số tiền</th>
                    <th>Lý do</th>
                    <th>Trạng thái</th>
                    <th>Mã giao dịch</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>

                <tbody>
                  {refunds.map((refund) => (
                    <tr key={refund.id}>
                      {/* Customer */}
                      <td>
                        <div className="refund-customer">
                          <strong>
                            {refund.booking?.user?.fullName || '—'}
                          </strong>
                          <span>
                            {refund.booking?.user?.email || ''}
                          </span>
                        </div>
                      </td>

                      {/* Court */}
                      <td>
                        <div className="refund-court">
                          <strong>
                            {refund.booking?.court?.name || '—'}
                          </strong>
                          <span>
                            {refund.booking?.court?.venue?.name || ''}
                          </span>
                        </div>
                      </td>

                      {/* Booking time */}
                      <td>
                        <div className="refund-booking-time">
                          <span>
                            {refund.booking?.startAt
                              ? new Date(
                                  refund.booking.startAt,
                                ).toLocaleString('vi-VN')
                              : '—'}
                          </span>
                          <span>
                            {refund.booking?.endAt
                              ? new Date(
                                  refund.booking.endAt,
                                ).toLocaleString('vi-VN')
                              : ''}
                          </span>
                        </div>
                      </td>

                      {/* Amount */}
                      <td>
                        <strong className="refund-amount">
                          {Number(refund.amount).toLocaleString('vi-VN')} đ
                        </strong>
                      </td>

                      {/* Reason */}
                      <td>
                        <div className="refund-reason">
                          {refund.reason || 'Không có lý do'}
                        </div>
                      </td>

                      {/* Status */}
                      <td>
                        <span
                          className={`refund-status refund-${refund.status.toLowerCase()}`}
                        >
                          <span className="refund-status-dot" />
                          {statusLabels[refund.status]}
                        </span>
                      </td>

                      {/* Transaction reference */}
                      <td>
                        <span className="transaction-reference">
                          {refund.transactionReference || '—'}
                        </span>
                      </td>

                      {/* Actions */}
                      <td>
                        {refund.status === 'REQUESTED' ||
                        refund.status === 'PROCESSING' ? (
                          <div className="refund-actions">
                            <button
                              type="button"
                              className="btn-complete"
                              disabled={processingId === refund.id}
                              onClick={() =>
                                handleProcess(refund, 'COMPLETED')
                              }
                            >
                              {processingId === refund.id
                                ? 'Đang xử lý...'
                                : 'Xác nhận hoàn'}
                            </button>

                            <button
                              type="button"
                              className="btn-reject"
                              disabled={processingId === refund.id}
                              onClick={() =>
                                handleProcess(refund, 'REJECTED')
                              }
                            >
                              Từ chối
                            </button>
                          </div>
                        ) : (
                          <span className="refund-done">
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
