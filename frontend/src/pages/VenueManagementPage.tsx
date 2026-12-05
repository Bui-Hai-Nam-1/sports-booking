
import { useCallback, useState } from "react";
import { Link, useLocation } from "react-router-dom";

import { api } from "../lib/api";
import { useAsyncResource } from "../hooks/useAsyncResource";
import type { Venue } from "../types/venue";
import "./VenueManagementPage.css"
const errorMessage = (reason: unknown): string => {
  if (typeof reason === "object" && reason !== null && "response" in reason) {
    const response = (
      reason as {
        response?: { data?: { message?: string | string[] } };
      }
    ).response;

    const message = response?.data?.message;

    if (Array.isArray(message)) return message.join(", ");
    if (message) return message;
  }

  return reason instanceof Error ? reason.message : "Đã xảy ra lỗi.";
};

const statusLabel: Record<Venue["status"], string> = {
  PENDING: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  REJECTED: "Bị từ chối",
};

export function VenueManagementPage() {
  const location = useLocation();

  const [deletingId, setDeletingId] = useState("");
  const [actionError, setActionError] = useState("");

  const locationState = location.state as { notice?: string } | null;

  const loadVenues = useCallback(async () => {
    const { data } = await api.get<Venue[]>("/venues/mine");
    return data;
  }, []);

  const venuesResource = useAsyncResource(loadVenues);
  const venues = venuesResource.data ?? [];

  const approvedCount = venues.filter(
    (venue) => venue.status === "APPROVED",
  ).length;

  const pendingCount = venues.filter(
    (venue) => venue.status === "PENDING",
  ).length;

  const deleteVenue = async (venue: Venue) => {
    const confirmed = window.confirm(
      `Bạn có chắc muốn xóa cụm sân "${venue.name}" không?\n\nNếu cụm sân đã có lịch sử đặt sân hoặc đánh giá, hệ thống sẽ chỉ chuyển sang trạng thái ngừng hoạt động để bảo toàn dữ liệu.`,
    );

    if (!confirmed) return;

    setDeletingId(venue.id);
    setActionError("");

    try {
      const response = await api.delete(`/venues/${venue.id}`);
      const result = response.data?.data ?? response.data;

      if (result?.deleted === true) {
        window.alert(`Đã xóa cụm sân "${venue.name}" thành công.`);
      } else if (result?.deleted === false) {
        window.alert(
          result.message ||
            `Cụm sân "${venue.name}" đã được chuyển sang trạng thái ngừng hoạt động vì còn dữ liệu lịch sử.`,
        );
      } else {
        window.alert(
          "Máy chủ đã xử lý yêu cầu. Vui lòng kiểm tra lại danh sách.",
        );
      }

      await venuesResource.reload();
    } catch (error) {
      setActionError(errorMessage(error));
    } finally {
      setDeletingId("");
    }
  };

  return (
    <section className="management-page venue-management-page">
      <header className="management-hero">
        <div className="management-hero-copy">
          <p className="eyebrow">KHÔNG GIAN CHỦ SÂN</p>

          <h1>Quản lý sân thể thao</h1>

          <p className="page-intro">
            Quản lý thông tin, trạng thái, sân con và bảng giá của các cụm sân
            tại một nơi.
          </p>
        </div>

        <Link
          to="/owner/venues/new"
          className="button button-primary add-venue-button"
        >
          <span aria-hidden="true">＋</span> Thêm cụm sân
        </Link>
      </header>

      {locationState?.notice && (
        <p className="notice" role="status">
          {locationState.notice}
        </p>
      )}

      {actionError && (
        <p className="error-message" role="alert">
          {actionError}
        </p>
      )}

      {venuesResource.error && (
        <div className="panel">
          <p className="error-message" role="alert">
            Không thể tải danh sách sân:{" "}
            {errorMessage(venuesResource.error)}
          </p>

          <button
            type="button"
            className="button button-primary"
            onClick={() => void venuesResource.reload()}
          >
            Thử tải lại
          </button>
        </div>
      )}

      <div className="venue-list-stats">
        <div className="panel venue-stat-card">
          <span className="section-kicker">TỔNG ĐỊA ĐIỂM</span>
          <strong>{venues.length}</strong>
          <span>Cụm sân đã đăng ký</span>
        </div>

        <div className="panel venue-stat-card">
          <span className="section-kicker">ĐÃ ĐƯỢC DUYỆT</span>
          <strong>{approvedCount}</strong>
          <span>Có thể quản lý hoạt động</span>
        </div>

        <div className="panel venue-stat-card">
          <span className="section-kicker">ĐANG CHỜ DUYỆT</span>
          <strong>{pendingCount}</strong>
          <span>Đang được xem xét</span>
        </div>
      </div>

      <div className="panel venue-list-panel">
        <div className="panel-heading">
          <div>
            <span className="section-kicker">DANH SÁCH ĐỊA ĐIỂM</span>
            <h2>Cụm sân của tôi</h2>
          </div>

          <button
            type="button"
            className="button button-muted"
            disabled={venuesResource.loading}
            onClick={() => void venuesResource.reload()}
          >
            {venuesResource.loading ? "Đang tải..." : "↻ Làm mới"}
          </button>
        </div>

        {venuesResource.loading && venues.length === 0 && (
          <p>Đang tải danh sách cụm sân...</p>
        )}

        {!venuesResource.loading &&
          !venuesResource.error &&
          venues.length === 0 && (
            <div className="venue-empty-card">
              <span className="venue-empty-icon" aria-hidden="true">
                ⌂
              </span>

              <strong>Bạn chưa có cụm sân nào</strong>

              <p>
                Hãy đăng ký địa điểm đầu tiên để bắt đầu quản lý sân thể thao
                của mình.
              </p>

              <Link
                to="/owner/venues/new"
                className="button button-primary"
              >
                ＋ Thêm cụm sân đầu tiên
              </Link>
            </div>
          )}

        {venues.length > 0 && (
          <div className="venue-list">
            {venues.map((venue) => {
              const canManage =
                venue.status === "APPROVED" && venue.isActive;

              // Chỉ đếm sân con đang hoạt động.
              const activeCourts =
                venue.courts?.filter((court) => court.isActive) ?? [];

              return (
                <article className="venue-choice" key={venue.id}>
                  {venue.imageUrls?.[0] ? (
                    <img
                      className="venue-choice-image"
                      src={venue.imageUrls[0]}
                      alt={venue.name}
                    />
                  ) : (
                    <div
                      className="venue-choice-placeholder"
                      aria-hidden="true"
                    >
                      ⌂
                    </div>
                  )}

                  <div className="venue-choice-copy">
                    <div className="venue-choice-title">
                      <strong>{venue.name}</strong>

                      <span
                        className={`status status-${venue.status.toLowerCase()}`}
                      >
                        {statusLabel[venue.status]}
                      </span>
                    </div>

                    <p className="venue-choice-address">
                      {venue.address}
                    </p>

                    <div className="venue-choice-meta">
                      <span>
                        {activeCourts.length} sân con
                        {" · "}
                        {venue.sportTypes?.length ?? 0} môn thể thao
                      </span>

                      <span>
                        {venue.isActive
                          ? "● Đang hoạt động"
                          : "○ Đang ngừng hoạt động"}
                      </span>
                    </div>

                    <div className="venue-card-actions">
                      <Link
                        to={`/owner/venues/${venue.id}/edit`}
                        className="venue-action-button venue-edit-button"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: "7px",
                          minWidth: "115px",
                          padding: "10px 18px",
                          borderRadius: "9px",
                          border: "1px solid #2563eb",
                          background: "#2563eb",
                          color: "#ffffff",
                          fontSize: "14px",
                          fontWeight: 600,
                          textDecoration: "none",
                          cursor: "pointer",
                        }}
                      >
                        <span aria-hidden="true">✎</span>
                        Chỉnh sửa
                      </Link>


                      <button
                        type="button"
                        className="venue-action-button venue-delete-button"
                        disabled={deletingId === venue.id}
                        onClick={() => void deleteVenue(venue)}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: "7px",
                          minWidth: "90px",
                          padding: "10px 18px",
                          borderRadius: "9px",
                          border: "1px solid #fecaca",
                          background: "#fff7f7",
                          color: "#dc2626",
                          fontSize: "14px",
                          fontWeight: 600,
                          cursor:
                            deletingId === venue.id
                              ? "not-allowed"
                              : "pointer",
                          opacity: deletingId === venue.id ? 0.6 : 1,
                        }}
                      >
                        <span aria-hidden="true">⌫</span>
                        {deletingId === venue.id ? "Đang xóa..." : "Xóa"}
                      </button>
                    </div>

                    {!canManage && (
                      <p className="venue-management-hint">
                        Bạn cần chờ cụm sân được duyệt và kích hoạt trước khi
                        quản lý sân con và bảng giá.
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
