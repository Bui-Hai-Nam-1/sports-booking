
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "../../lib/api";
import type {
  Court,
  MaintenanceBlock,
  PricingRule,
  Venue,
} from "../../types/venue";
import {
  TabsList,
  TabsPanel,
  TabsRoot,
  TabsTrigger,
} from "../Tabs";



function getErrorMessage(error: unknown): string {
  if (
    typeof error === "object" &&
    error !== null &&
    "response" in error
  ) {
    const response = (
      error as {
        response?: {
          data?: {
            message?: string | string[];
          };
        };
      }
    ).response;

    const message = response?.data?.message;

    if (Array.isArray(message)) return message.join(", ");
    if (message) return message;
  }

  return error instanceof Error
    ? error.message
    : "Đã xảy ra lỗi.";
}

interface VenueEditorProps {
  venue: Venue;
}

export function VenueEditor({ venue }: VenueEditorProps) {
  const courts = venue.courts ?? [];

  const [selectedCourtId, setSelectedCourtId] = useState(
    courts[0]?.id ?? "",
  );

  const [pricing, setPricing] = useState<PricingRule[]>([]);
  const [maintenance, setMaintenance] = useState<MaintenanceBlock[]>([]);

  const [pricingLoading, setPricingLoading] = useState(false);
  const [maintenanceLoading, setMaintenanceLoading] = useState(false);

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [formError, setFormError] = useState("");

  const selectedCourt = courts.find(
    (court) => court.id === selectedCourtId,
  );

  // Khi đổi cụm sân, chọn sân con đầu tiên.
  useEffect(() => {
    setSelectedCourtId(courts[0]?.id ?? "");
  }, [venue.id]);


  const loadPricing = useCallback(async () => {
    if (!selectedCourtId) {
      setPricing([]);
      return;
    }

    setPricingLoading(true);

    try {
      const { data } = await api.get<PricingRule[]>(
        `/courts/${selectedCourtId}/pricing`,
      );

      setPricing(data);
    } catch (error) {
      setFormError(getErrorMessage(error));
    } finally {
      setPricingLoading(false);
    }
  }, [selectedCourtId]);

  const loadMaintenance = useCallback(async () => {
    if (!selectedCourtId) {
      setMaintenance([]);
      return;
    }

    setMaintenanceLoading(true);

    try {
      const { data } = await api.get<MaintenanceBlock[]>(
        `/courts/${selectedCourtId}/maintenance`,
      );

      setMaintenance(data);
    } catch (error) {
      setFormError(getErrorMessage(error));
    } finally {
      setMaintenanceLoading(false);
    }
  }, [selectedCourtId]);


  useEffect(() => {
    void loadPricing();
    void loadMaintenance();
  }, [loadPricing, loadMaintenance]);

  async function runAction(action: () => Promise<unknown>) {
    setNotice("");
    setFormError("");
    setSaving(true);

    try {
      await action();
      setNotice("Thao tác thành công.");

      await Promise.all([
        loadPricing(),
        loadMaintenance(),
      ]);
    } catch (error) {
      setFormError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  function updateVenue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const form = new FormData(event.currentTarget);

    void runAction(async () => {
      await api.patch(`/venues/${venue.id}`, {
        name: form.get("name"),
        address: form.get("address"),
        description: form.get("description") || undefined,
        sportTypes: String(form.get("sportTypes") ?? "")
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean),
        imageUrls: String(form.get("imageUrls") ?? "")
  .split(/\n|,/)
  .map((value) => value.trim())
  .filter((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  }),
        videoUrls: String(form.get("videoUrls") ?? "")
          .split(/\n|,/)
          .map((value) => value.trim())
          .filter(Boolean),
      });
    });
  }

  function createCourt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const formElement = event.currentTarget;
    const form = new FormData(formElement);

    void runAction(async () => {
      const { data } = await api.post<Court>(
        `/venues/${venue.id}/courts`,
        {
          name: form.get("courtName"),
          sportType: form.get("courtSport"),
        },
      );

      formElement.reset();

      if (data?.id) {
        setSelectedCourtId(data.id);
      }
    });
  }


  function createPricing(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();

  if (!selectedCourt) return;

  const formElement = event.currentTarget;
  const form = new FormData(formElement);

  void runAction(async () => {
    const startsAt = String(form.get("startsAt") ?? "");
    const endsAt = String(form.get("endsAt") ?? "");
    const pricePerHour = Number(form.get("pricePerHour"));

    if (startsAt >= endsAt) {
      throw new Error("Giờ kết thúc phải sau giờ bắt đầu.");
    }

    if (!Number.isFinite(pricePerHour) || pricePerHour <= 0) {
      throw new Error("Giá thuê phải lớn hơn 0.");
    }

    await api.post(
      `/courts/${selectedCourt.id}/pricing`,
      {
        type: "STANDARD",
        weekday: null,
        pricePerHour,
        startsAt,
        endsAt,
      },
    );

    formElement.reset();
  });
}

  function createMaintenance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedCourt) return;

    const formElement = event.currentTarget;
    const form = new FormData(formElement);

    void runAction(async () => {
      const startAt = new Date(String(form.get("startAt")));
      const endAt = new Date(String(form.get("endAt")));

      if (
        Number.isNaN(startAt.getTime()) ||
        Number.isNaN(endAt.getTime()) ||
        endAt <= startAt
      ) {
        throw new Error("Thời gian kết thúc phải sau thời gian bắt đầu.");
      }

      await api.post(
        `/courts/${selectedCourt.id}/maintenance`,
        {
          startAt: startAt.toISOString(),
          endAt: endAt.toISOString(),
          reason: form.get("reason"),
        },
      );

      formElement.reset();
    });
  }

  return (
    <div className="venue-editor">
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}

      {formError && (
        <p className="error-message" role="alert">
          {formError}
        </p>
      )}

      <TabsRoot defaultValue="courts">
        <TabsList>
          <TabsTrigger value="courts">Sân con</TabsTrigger>
          <TabsTrigger value="venue">Thông tin cụm sân</TabsTrigger>
          <TabsTrigger value="pricing">Bảng giá</TabsTrigger>
          <TabsTrigger value="maintenance">Bảo trì</TabsTrigger>
        </TabsList>

        {/* THÔNG TIN CỤM SÂN */}
        <TabsPanel value="venue">
          <div className="panel">
            <div className="panel-heading">
              <h2>Thông tin cụm sân</h2>

              <span
                className={`status status-${venue.status.toLowerCase()}`}
              >
                {venue.status}
              </span>
            </div>

            <form className="form-stack" onSubmit={updateVenue}>
              <label>
                Tên cụm sân
                <input
                  name="name"
                  defaultValue={venue.name}
                  required
                  disabled={saving}
                />
              </label>

              <label>
                Địa chỉ
                <input
                  name="address"
                  defaultValue={venue.address}
                  required
                  disabled={saving}
                />
              </label>

              <label>
                Môn thể thao, cách nhau bằng dấu phẩy
                <input
                  name="sportTypes"
                  defaultValue={venue.sportTypes.join(", ")}
                  disabled={saving}
                />
              </label>

              <label>
                URL hình ảnh, mỗi dòng hoặc dấu phẩy một URL
                <textarea
                  name="imageUrls"
                  defaultValue={venue.imageUrls.join("\n")}
                  rows={3}
                  disabled={saving}
                />
              </label>

              <label>
                URL video, mỗi dòng một URL
                <textarea
                  name="videoUrls"
                  defaultValue={venue.videoUrls.join("\n")}
                  rows={2}
                  disabled={saving}
                />
              </label>

              <label>
                Mô tả
                <textarea
                  name="description"
                  defaultValue={venue.description ?? ""}
                  rows={3}
                  disabled={saving}
                />
              </label>

              <button
                className="button button-primary"
                disabled={saving}
              >
                Lưu thông tin
              </button>
            </form>

            


          </div>
        </TabsPanel>

        {/* SÂN CON */}
        <TabsPanel value="courts">
          <div className="panel">
            <h2>Sân con</h2>

            <div className="court-list">
              {courts.map((court) => (
                <div className="court-row" key={court.id}>
                  <button
                    type="button"
                    className="court-select"
                    onClick={() => setSelectedCourtId(court.id)}
                  >
                    <strong>{court.name}</strong>
                    <span>{court.sportType}</span>
                    <small>
                      {court.isActive ? "Đang hoạt động" : "Đã khóa"}
                    </small>
                  </button>



                  
<button
  type="button"
  className="button button-danger"
  disabled={saving}
  onClick={() => {
    const reason = window.prompt(
      `Nhập lý do muốn đóng sân "${court.name}":`,
    );

    if (reason === null) return;

    if (!reason.trim()) {
      window.alert("Bạn cần nhập lý do đóng sân.");
      return;
    }

    if (reason.trim().length > 1000) {
      window.alert("Lý do không được vượt quá 1000 ký tự.");
      return;
    }

    void runAction(async () => {
      await api.post(`/courts/${court.id}/closure-requests`, {
        reason: reason.trim(),
      });
    });
  }}
>
  Gửi yêu cầu đóng sân
</button>

                </div>
              ))}

              {!courts.length && <p>Chưa có sân con.</p>}
            </div>

            <form className="inline-form" onSubmit={createCourt}>
              <label>
                Tên sân
                <input
                  name="courtName"
                  required
                  minLength={2}
                  disabled={saving}
                />
              </label>

              <label>
                Môn thể thao
                <input
                  name="courtSport"
                  required
                  minLength={2}
                  disabled={saving}
                />
              </label>

              <button
                className="button button-primary"
                disabled={saving}
              >
                Thêm sân
              </button>
            </form>
          </div>
        </TabsPanel>


        {/* BẢNG GIÁ */}
        <TabsPanel value="pricing">
          <div className="panel">
            <h2>Bảng giá theo sân</h2>

            <CourtPicker
              courts={courts}
              selectedCourtId={selectedCourtId}
              setSelectedCourtId={setSelectedCourtId}
            />

            {!selectedCourt && (
              <p>Chọn sân con để cấu hình giá.</p>
            )}

            {selectedCourt && (
              <>
                <div className="rule-list">
                  {pricingLoading && <p>Đang tải giá...</p>}

                  {pricing.map((rule) => (
                    <div className="rule-row" key={rule.id}>
                      <span>
                        <strong>Giá thuê</strong>
                        {" · "}
                        Áp dụng tất cả các ngày
                        {" · "}
                        {rule.startsAt}–{rule.endsAt}
                      </span>

                      <strong>
                        {Number(rule.pricePerHour).toLocaleString("vi-VN")}
                        {" đ/giờ"}
                      </strong>

                      <button
                        type="button"
                        className="button button-danger"
                        disabled={saving}
                        onClick={() =>
                          void runAction(async () => {
                            await api.delete(
                              `/courts/${selectedCourt.id}/pricing/${rule.id}`,
                            );
                          })
                        }
                      >
                        Xóa
                      </button>
                    </div>
                  ))}
                </div>

                <form className="inline-form" onSubmit={createPricing}>
  <label>
    Giá/giờ (VNĐ)
    <input
      name="pricePerHour"
      type="number"
      min="1"
      step="1"
      required
      disabled={saving}
    />
  </label>

  <label>
    Từ
    <input
      name="startsAt"
      type="time"
      defaultValue="06:00"
      required
      disabled={saving}
    />
  </label>

  <label>
    Đến
    <input
      name="endsAt"
      type="time"
      defaultValue="07:00"
      required
      disabled={saving}
    />
  </label>

  <button
    className="button button-primary"
    disabled={saving}
  >
    Thêm mức giá
  </button>
</form>
              </>
            )}
          </div>
        </TabsPanel>

        {/* BẢO TRÌ */}
        <TabsPanel value="maintenance">
          <div className="panel">
            <h2>Khóa lịch bảo trì</h2>

            <CourtPicker
              courts={courts}
              selectedCourtId={selectedCourtId}
              setSelectedCourtId={setSelectedCourtId}
            />

            {!selectedCourt && (
              <p>Chọn sân con để quản lý lịch bảo trì.</p>
            )}

            {selectedCourt && (
              <>
                {maintenanceLoading && <p>Đang tải lịch...</p>}

                <div className="rule-list">
                  {maintenance.map((block) => (
                    <div className="rule-row" key={block.id}>
                      <span>
                        <strong>{block.reason}</strong>
                        <br />
                        {new Date(block.startAt).toLocaleString("vi-VN")}
                        {" – "}
                        {new Date(block.endAt).toLocaleString("vi-VN")}
                      </span>

                      <button
                        type="button"
                        className="button button-danger"
                        disabled={saving}
                        onClick={() =>
                          void runAction(async () => {
                            await api.delete(
                              `/courts/${selectedCourt.id}/maintenance/${block.id}`,
                            );
                          })
                        }
                      >
                        Xóa khóa lịch
                      </button>
                    </div>
                  ))}
                </div>

                <form
                  className="inline-form"
                  onSubmit={createMaintenance}
                >
                  <label>
                    Bắt đầu
                    <input
                      name="startAt"
                      type="datetime-local"
                      required
                      disabled={saving}
                    />
                  </label>

                  <label>
                    Kết thúc
                    <input
                      name="endAt"
                      type="datetime-local"
                      required
                      disabled={saving}
                    />
                  </label>

                  <label>
                    Lý do
                    <input
                      name="reason"
                      required
                      minLength={3}
                      disabled={saving}
                    />
                  </label>

                  <button
                    className="button button-primary"
                    disabled={saving}
                  >
                    Khóa lịch
                  </button>
                </form>
              </>
            )}
          </div>
        </TabsPanel>
      </TabsRoot>
    </div>
  );
}

function CourtPicker({
  courts,
  selectedCourtId,
  setSelectedCourtId,
}: {
  courts: Court[];
  selectedCourtId: string;
  setSelectedCourtId: (id: string) => void;
}) {
  return (
    <label className="court-picker">
      Sân con
      <select
        value={selectedCourtId}
        onChange={(event) => setSelectedCourtId(event.target.value)}
      >
        <option value="">Chọn sân</option>

        {courts.map((court) => (
          <option key={court.id} value={court.id}>
            {court.name} · {court.sportType}
          </option>
        ))}
      </select>
    </label>
  );
}
