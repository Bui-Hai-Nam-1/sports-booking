// import "./VenueScheduleFields.css";
import Time24Input from "./Time24Input";
export interface OpeningHourForm {
  weekday: number;
  opensAt: string;
  closesAt: string;
  isClosed: boolean;
}

export interface CourtOperatingWindowForm {
  id?: string;
  opensAt: string;
  closesAt: string;
}

export interface CourtForm {
  id?: string;
  name: string;
  sportType: string;
  isActive: boolean;
  pricePerHour: number | string;
  operatingWindows: CourtOperatingWindowForm[];
}

interface Props {
  openingHours: OpeningHourForm[];
  onOpeningHoursChange: (hours: OpeningHourForm[]) => void;
  courts: CourtForm[];
  onCourtsChange: (courts: CourtForm[]) => void;
  onRequestClosure: (courtId: string, reason: string) => Promise<void>;
  disabled?: boolean;
}

export function createDefaultOpeningHours(): OpeningHourForm[] {
  return Array.from({ length: 7 }, (_, weekday) => ({
    weekday,
    opensAt: "06:00",
    closesAt: "22:00",
    isClosed: false,
  }));
}

export function VenueScheduleFields({
  courts,
  onCourtsChange,
  onRequestClosure,
  disabled = false,
}: Props) {
  function addCourt() {
    onCourtsChange([
      ...courts,
      {
        name: "",
        sportType: "",
        isActive: true,
        pricePerHour: 100000,
        operatingWindows: [
          { opensAt: "07:00", closesAt: "11:00" },
          { opensAt: "13:00", closesAt: "19:00" },
        ],
      },
    ]);
  }

  function updateCourt(index: number, changes: Partial<CourtForm>) {
    onCourtsChange(
      courts.map((court, i) =>
        i === index ? { ...court, ...changes } : court,
      ),
    );
  }

  function removeCourt(index: number) {
    onCourtsChange(courts.filter((_, i) => i !== index));
  }

  async function requestClosure(court: CourtForm) {
    if (!court.id) return;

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

    await onRequestClosure(court.id, reason.trim());
  }

  function addOperatingWindow(courtIndex: number) {
    const court = courts[courtIndex];
    if (!court) return;

    updateCourt(courtIndex, {
      operatingWindows: [
        ...court.operatingWindows,
        { opensAt: "19:00", closesAt: "22:00" },
      ],
    });
  }

  function updateOperatingWindow(
    courtIndex: number,
    windowIndex: number,
    changes: Partial<CourtOperatingWindowForm>,
  ) {
    const court = courts[courtIndex];
    if (!court) return;

    updateCourt(courtIndex, {
      operatingWindows: court.operatingWindows.map((window, i) =>
        i === windowIndex ? { ...window, ...changes } : window,
      ),
    });
  }

  function removeOperatingWindow(
    courtIndex: number,
    windowIndex: number,
  ) {
    const court = courts[courtIndex];
    if (!court) return;

    updateCourt(courtIndex, {
      operatingWindows: court.operatingWindows.filter(
        (_, i) => i !== windowIndex,
      ),
    });
  }

  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <span className="section-kicker">QUẢN LÝ SÂN CON</span>
          <h2>Danh sách sân và giờ hoạt động</h2>
          <p>
            Mỗi sân có giá thuê cố định theo giờ và các khung giờ
            hoạt động riêng, áp dụng giống nhau tất cả các ngày.
          </p>
        </div>

        <button
          type="button"
          className="button button-primary"
          onClick={addCourt}
          disabled={disabled}
        >
          + Thêm sân
        </button>
      </div>

      {courts.length === 0 ? (
        <p className="empty-state">
          Chưa có sân con. Nhấn “Thêm sân” để tạo sân đầu tiên.
        </p>
      ) : (
        <div className="court-form-list">
          {courts.map((court, courtIndex) => (
            <article
              className="court-form-card"
              key={court.id ?? `new-court-${courtIndex}`}
            >
              <div className="panel-heading">
                <h3>Sân {courtIndex + 1}</h3>

                {court.id ? (
                  <button
                    type="button"
                    className="button button-danger"
                    onClick={() => {
                      void requestClosure(court).catch(() => {
                        // Lỗi được hiển thị bởi component cha.
                      });
                    }}
                    disabled={disabled}
                  >
                    Gửi yêu cầu đóng sân
                  </button>
                ) : (
                  <button
                    type="button"
                    className="button button-muted"
                    onClick={() => removeCourt(courtIndex)}
                    disabled={disabled}
                  >
                    Xóa sân
                  </button>
                )}
              </div>

              <div className="venue-form-fields">
                <label>
                  Tên sân
                  <input
                    value={court.name}
                    onChange={(event) =>
                      updateCourt(courtIndex, {
                        name: event.target.value,
                      })
                    }
                    placeholder="Ví dụ: Sân cầu lông số 1"
                    disabled={disabled}
                    required
                  />
                </label>

                <label>
                  Môn thể thao
                  <input
                    value={court.sportType}
                    onChange={(event) =>
                      updateCourt(courtIndex, {
                        sportType: event.target.value,
                      })
                    }
                    placeholder="Ví dụ: Cầu lông"
                    disabled={disabled}
                    required
                  />
                </label>

                <label>
                  Giá thuê mỗi giờ (VNĐ)
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={court.pricePerHour}
                    onChange={(event) =>
                      updateCourt(courtIndex, {
                        pricePerHour: event.target.value,
                      })
                    }
                    placeholder="Ví dụ: 150000"
                    disabled={disabled}
                    required
                  />
                </label>
              </div>

              <div className="pricing-section">
                <div className="panel-heading">
                  <div>
                    <h4>Khung giờ hoạt động</h4>
                    <p>
                      Các khung giờ không được chồng lấn nhau.
                    </p>
                  </div>

                  <button
                    type="button"
                    className="button button-muted"
                    onClick={() => addOperatingWindow(courtIndex)}
                    disabled={disabled}
                  >
                    + Thêm khung giờ
                  </button>
                </div>

                {court.operatingWindows.length === 0 ? (
                  <p className="empty-state">
                    Chưa có khung giờ hoạt động cho sân này.
                  </p>
                ) : (
                  <div className="pricing-rule-list">
                    {court.operatingWindows.map((window, windowIndex) => (
                      <div
                        className="pricing-rule-row"
                        key={window.id ?? `new-window-${windowIndex}`}
                      >
                        <label>
  Từ giờ
  <Time24Input
    value={window.opensAt}
    disabled={disabled}
    required
    onChange={(value: string) =>
      updateOperatingWindow(courtIndex, windowIndex, {
        opensAt: value,
      })
    }
  />
</label>

                        <label>
  Đến giờ
  <Time24Input
    value={window.closesAt}
    disabled={disabled}
    required
    onChange={(value: string) =>
      updateOperatingWindow(courtIndex, windowIndex, {
        closesAt: value,
      })
    }
  />
</label>
                        <button
                          type="button"
                          className="button button-muted"
                          onClick={() =>
                            removeOperatingWindow(courtIndex, windowIndex)
                          }
                          disabled={disabled}
                        >
                          Xóa khung giờ
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
