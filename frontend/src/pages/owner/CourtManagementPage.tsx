
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { extractErrorMessage } from '../../lib/api';
import type { Court, Venue } from '../../types/venue';
import './CourtManagementPage.css';

interface CourtForm {
  name: string;
  sportType: string;
}

const initialForm: CourtForm = {
  name: '',
  sportType: 'Cầu lông',
};

export function CourtManagementPage() {
  const { venueId } = useParams<{ venueId: string }>();

  const [venue, setVenue] = useState<Venue | null>(null);
  const [courts, setCourts] = useState<Court[]>([]);
  const [form, setForm] = useState<CourtForm>(initialForm);
  const [editingCourtId, setEditingCourtId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadCourts = useCallback(async () => {
    if (!venueId) {
      setError('Không tìm thấy mã cụm sân.');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError('');

      const response = await api.get(
        `/venues/${venueId}/courts/manage`,
      );

      // Hỗ trợ cả API trả về danh sách sân trực tiếp
      // và API trả về object có thuộc tính courts.
      const result = response.data;
      const courtList = Array.isArray(result)
        ? result
        : Array.isArray(result?.courts)
          ? result.courts
          : [];

      setCourts(courtList);

      if (!Array.isArray(result) && result?.name) {
        setVenue(result as Venue);
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [venueId]);

  useEffect(() => {
    void loadCourts();
  }, [loadCourts]);

  const resetForm = () => {
    setForm(initialForm);
    setEditingCourtId(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!venueId || !form.name.trim() || !form.sportType.trim()) {
      setError('Vui lòng nhập đầy đủ tên sân và môn thể thao.');
      return;
    }

    try {
      setSaving(true);
      setError('');
      setNotice('');

      const payload = {
        name: form.name.trim(),
        sportType: form.sportType.trim(),
        imageUrls: [],
      };

      if (editingCourtId) {
        await api.patch(`/venues/courts/${editingCourtId}`, {
          name: payload.name,
          sportType: payload.sportType,
        });
        setNotice('Cập nhật sân thành công.');
      } else {
        await api.post(`/venues/${venueId}/courts`, payload);
        setNotice('Thêm sân mới thành công.');
      }

      resetForm();
      await loadCourts();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (court: Court) => {
    setEditingCourtId(court.id);
    setForm({
      name: court.name,
      sportType: court.sportType,
    });
    setNotice('');
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeactivate = async (court: Court) => {
  const reason = window.prompt(
    `Nhập lý do muốn đóng sân "${court.name}":`,
  );

  if (reason === null) return;

  if (!reason.trim()) {
    window.alert('Bạn cần nhập lý do đóng sân.');
    return;
  }

  if (reason.trim().length > 1000) {
    window.alert('Lý do không được vượt quá 1000 ký tự.');
    return;
  }

  try {
    setSaving(true);
    setError('');
    setNotice('');

    await api.post(`/courts/${court.id}/closure-requests`, {
      reason: reason.trim(),
    });

    setNotice('Đã gửi yêu cầu đóng sân. Vui lòng chờ Admin xét duyệt.');

  } catch (err) {
    setError(extractErrorMessage(err));
  } finally {
    setSaving(false);
  }
};

  if (!venueId) {
    return (
      <main className="court-management-page">
        <div className="court-management-alert error">
          Không tìm thấy mã cụm sân trên đường dẫn.
        </div>
      </main>
    );
  }

  return (
    <main className="court-management-page">
      <div className="court-management-header">
        <div>
          <Link to="/owner/venues" className="court-management-back">
            ← Quay lại danh sách cụm sân
          </Link>
          <p className="court-management-eyebrow">QUẢN LÝ CHỦ SÂN</p>
          <h1>{venue?.name || 'Quản lý sân con'}</h1>
          <p className="court-management-description">
            Thêm, chỉnh sửa và quản lý trạng thái các sân thuộc cụm sân.
          </p>
        </div>

        <div className="court-management-count">
          <strong>{courts.length}</strong>
          <span>Tổng số sân</span>
        </div>
      </div>

      {error && (
        <div className="court-management-alert error">{error}</div>
      )}

      {notice && (
        <div className="court-management-alert success">{notice}</div>
      )}

      <section className="court-management-panel">
        <div className="court-management-panel-heading">
          <div>
            <h2>{editingCourtId ? 'Chỉnh sửa sân' : 'Thêm sân mới'}</h2>
            <p>Nhập thông tin cơ bản của sân.</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="court-management-form">
          <label>
            Tên sân
            <input
              value={form.name}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  name: event.target.value,
                }))
              }
              placeholder="Ví dụ: Sân cầu lông số 1"
              maxLength={100}
              required
            />
          </label>

          <label>
            Môn thể thao
            <select
              value={form.sportType}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  sportType: event.target.value,
                }))
              }
              required
            >
              <option value="Cầu lông">Cầu lông</option>
              <option value="Bóng đá">Bóng đá</option>
              <option value="Tennis">Tennis</option>
              <option value="Pickleball">Pickleball</option>
              <option value="Bóng rổ">Bóng rổ</option>
            </select>
          </label>

          <div className="court-management-form-actions">
            <button type="submit" disabled={saving}>
              {saving
                ? 'Đang lưu...'
                : editingCourtId
                  ? 'Lưu thay đổi'
                  : '＋ Thêm sân'}
            </button>

            {editingCourtId && (
              <button
                type="button"
                className="secondary"
                onClick={resetForm}
                disabled={saving}
              >
                Hủy chỉnh sửa
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="court-management-panel">
        <div className="court-management-panel-heading">
          <div>
            <h2>Danh sách sân</h2>
            <p>Danh sách các sân thuộc cụm sân này.</p>
          </div>

          <button
            type="button"
            className="court-management-refresh"
            onClick={() => void loadCourts()}
            disabled={loading}
          >
            Làm mới
          </button>
        </div>

        {loading ? (
          <div className="court-management-empty">Đang tải danh sách sân...</div>
        ) : courts.length === 0 ? (
          <div className="court-management-empty">
            Chưa có sân nào. Hãy thêm sân đầu tiên ở biểu mẫu phía trên.
          </div>
        ) : (
          <div className="court-management-list">
            {courts.map((court) => (
              <article className="court-management-item" key={court.id}>
                <div className="court-management-item-info">
                  <h3>{court.name}</h3>
                  <p>{court.sportType}</p>
                  <span
                    className={`court-management-status ${
                      court.isActive ? 'active' : 'inactive'
                    }`}
                  >
                    {court.isActive ? 'Đang hoạt động' : 'Đã ngừng hoạt động'}
                  </span>
                </div>

                <div className="court-management-item-actions">
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => handleEdit(court)}
                    disabled={!court.isActive}
                  >
                    Chỉnh sửa
                  </button>

                  {court.isActive && (
  <button
    type="button"
    className="danger"
    onClick={() => void handleDeactivate(court)}
    disabled={saving}
  >
    Gửi yêu cầu đóng sân
  </button>
)}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
