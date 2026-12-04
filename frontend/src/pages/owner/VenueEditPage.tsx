
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { api } from "../../lib/api";
import { useAsyncResource } from "../../hooks/useAsyncResource";
import type { Venue } from "../../types/venue";
import {
  VenueScheduleFields,
  type OpeningHourForm,
  type CourtForm,
} from "../../components/owner/VenueScheduleFields";

interface PreviewFile {
  file: File;
  url: string;
}

interface VenueWithSchedule extends Venue {
  openingHours?: OpeningHourForm[];
}

interface EditVenueData {
  venue: VenueWithSchedule;
  courts: CourtForm[];
}

const IMAGE_LIMIT = 12;
const VIDEO_LIMIT = 3;
const IMAGE_MAX_SIZE = 10 * 1024 * 1024;
const VIDEO_MAX_SIZE = 100 * 1024 * 1024;

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];

const statusLabel: Record<Venue["status"], string> = {
  PENDING: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  REJECTED: "Bị từ chối",
};

function getErrorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "response" in error) {
    const response = (
      error as {
        response?: { data?: { message?: string | string[] } };
      }
    ).response;

    const message = response?.data?.message;
    if (Array.isArray(message)) return message.join(", ");
    if (message) return message;
  }

  return error instanceof Error ? error.message : "Đã xảy ra lỗi.";
}




/**
 * Lưu sân con và giá.
 * Sân bị xóa khỏi danh sách sẽ được chuyển sang inactive.
 * Dữ liệu sân cũ vẫn được giữ trong database.
 */



async function saveCourts(
  venueId: string,
  currentCourts: CourtForm[],
  _previousCourts: CourtForm[],
) {
  for (const court of currentCourts) {
    const payload = {
      name: court.name.trim(),
      sportType: court.sportType.trim(),
      pricePerHour: Number(court.pricePerHour),
      operatingWindows: court.operatingWindows.map((window) => ({
        opensAt: window.opensAt,
        closesAt: window.closesAt,
      })),
    };

    if (!payload.name || !payload.sportType) {
      throw new Error("Tên sân và môn thể thao không được để trống.");
    }

    if (
      !Number.isFinite(payload.pricePerHour) ||
      payload.pricePerHour <= 0
    ) {
      throw new Error(`Giá thuê sân "${court.name}" không hợp lệ.`);
    }

    if (payload.operatingWindows.length === 0) {
      throw new Error(`Sân "${court.name}" cần ít nhất một khung giờ hoạt động.`);
    }

    for (const window of payload.operatingWindows) {
      if (window.opensAt >= window.closesAt) {
        throw new Error(`Khung giờ hoạt động của sân "${court.name}" không hợp lệ.`);
      }
    }

    if (court.id) {
      // Chỉ cập nhật thông tin, không thay đổi trạng thái hoạt động.
      await api.patch(`/venues/courts/${court.id}`, payload);
    } else {
      await api.post(`/venues/${venueId}/courts`, payload);
    }
  }
}




export function VenueEditPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [sportTypes, setSportTypes] = useState("");
  const [description, setDescription] = useState("");
  const [closureNotice, setClosureNotice] = useState("");

  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [videoUrls, setVideoUrls] = useState<string[]>([]);
  const [images, setImages] = useState<PreviewFile[]>([]);
  const [videos, setVideos] = useState<PreviewFile[]>([]);

  const [openingHours, setOpeningHours] = useState<OpeningHourForm[]>([]);
  const [courts, setCourts] = useState<CourtForm[]>([]);

  const originalCourts = useRef<CourtForm[]>([]);

  const [fileError, setFileError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [pending, setPending] = useState(false);

  const previewUrls = useRef<string[]>([]);

  const loadVenue = useCallback(async (): Promise<EditVenueData> => {
    if (!id) {
      throw new Error("Không tìm thấy ID cụm sân.");
    }

    const [{ data: venues }, { data: managedCourts }] =
      await Promise.all([
        api.get<VenueWithSchedule[]>("/venues/mine"),
        api.get<CourtForm[]>(`/venues/${id}/courts/manage`),
      ]);

    const venue = venues.find((item) => item.id === id);

    if (!venue) {
      throw new Error(
        "Không tìm thấy cụm sân hoặc bạn không có quyền quản lý cụm sân này.",
      );
    }

    // CHỈ HIỂN THỊ SÂN ĐANG HOẠT ĐỘNG.
    // Những sân đã xóa (isActive: false) vẫn được giữ trong database,
    // nhưng không xuất hiện lại trong form chỉnh sửa.
    const activeCourts = (managedCourts ?? []).filter(
      (court) => court.isActive === true,
    );

    return {
      venue,
      courts: activeCourts,
    };
  }, [id]);

  const venueResource = useAsyncResource(loadVenue, id);
  const loadedData = venueResource.data;
  const venue = loadedData?.venue;

  useEffect(() => {
    if (!loadedData) return;

    const currentVenue = loadedData.venue;
    const currentCourts = loadedData.courts ?? [];

    setName(currentVenue.name);
    setAddress(currentVenue.address);
    setSportTypes(currentVenue.sportTypes.join(", "));
    setDescription(currentVenue.description ?? "");
    setImageUrls(currentVenue.imageUrls ?? []);
    setVideoUrls(currentVenue.videoUrls ?? []);
    setOpeningHours(currentVenue.openingHours ?? []);

    setCourts(currentCourts);

    originalCourts.current = currentCourts.map((court) => ({
  ...court,
  pricePerHour: court.pricePerHour ?? 100000,
  operatingWindows: [...(court.operatingWindows ?? [])],
}));
  }, [loadedData]);

  useEffect(() => {
    return () => {
      previewUrls.current.forEach((url) =>
        URL.revokeObjectURL(url),
      );
    };
  }, []);

  function addFiles(
    files: FileList | null,
    kind: "image" | "video",
  ) {
    if (!files) return;

    setFileError("");

    const currentCount =
      kind === "image"
        ? imageUrls.length + images.length
        : videoUrls.length + videos.length;

    const limit = kind === "image" ? IMAGE_LIMIT : VIDEO_LIMIT;
    const maxSize =
      kind === "image" ? IMAGE_MAX_SIZE : VIDEO_MAX_SIZE;
    const allowedTypes =
      kind === "image" ? IMAGE_TYPES : VIDEO_TYPES;

    const additions: PreviewFile[] = [];

    for (const file of Array.from(files)) {
      if (!allowedTypes.includes(file.type)) {
        setFileError(
          kind === "image"
            ? "Ảnh chỉ hỗ trợ JPEG, PNG, WebP hoặc GIF."
            : "Video chỉ hỗ trợ MP4, WebM hoặc MOV.",
        );
        continue;
      }

      if (file.size > maxSize) {
        setFileError(
          kind === "image"
            ? "Mỗi ảnh có dung lượng tối đa 10 MB."
            : "Mỗi video có dung lượng tối đa 100 MB.",
        );
        continue;
      }

      if (currentCount + additions.length >= limit) {
        setFileError(
          kind === "image"
            ? `Chỉ được có tối đa ${IMAGE_LIMIT} ảnh.`
            : `Chỉ được có tối đa ${VIDEO_LIMIT} video.`,
        );
        break;
      }

      const url = URL.createObjectURL(file);
      previewUrls.current.push(url);
      additions.push({ file, url });
    }

    if (kind === "image") {
      setImages((previous) => [...previous, ...additions]);
    } else {
      setVideos((previous) => [...previous, ...additions]);
    }
  }

  function removeNewFile(
    kind: "image" | "video",
    index: number,
  ) {
    const selected = kind === "image" ? images : videos;
    const item = selected[index];

    if (!item) return;

    URL.revokeObjectURL(item.url);

    previewUrls.current = previewUrls.current.filter(
      (url) => url !== item.url,
    );

    if (kind === "image") {
      setImages((previous) =>
        previous.filter((_, i) => i !== index),
      );
    } else {
      setVideos((previous) =>
        previous.filter((_, i) => i !== index),
      );
    }
  }

  async function uploadFiles(files: File[]): Promise<string[]> {
    return Promise.all(
      files.map(async (file) => {
        const formData = new FormData();
        formData.append("file", file);

        const { data } = await api.post<{ url: string }>(
          "/venues/media",
          formData,
          {
            headers: {
              "Content-Type": "multipart/form-data",
            },
          },
        );

        return new URL(
          data.url,
          api.defaults.baseURL ?? window.location.origin,
        ).toString();
      }),
    );
  }
  async function handleRequestClosure(
  courtId: string,
  reason: string,
) {
  setSubmitError("");
  setClosureNotice("");

  try {
    await api.post(`/courts/${courtId}/closure-requests`, {
      reason,
    });

    setClosureNotice(
      "Đã gửi yêu cầu đóng sân. Vui lòng chờ Admin xét duyệt.",
    );
  } catch (error) {
    setSubmitError(getErrorMessage(error));
    throw error;
  }
}

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setSubmitError("");
    setFileError("");

    if (!id || !venue) return;

    const parsedSportTypes = [
      ...new Set(
        sportTypes
          .split(",")
          .map((sport) => sport.trim())
          .filter(Boolean),
      ),
    ];

    if (name.trim().length < 2) {
      setSubmitError(
        "Tên cụm sân phải có ít nhất 2 ký tự.",
      );
      return;
    }

    if (address.trim().length < 5) {
      setSubmitError(
        "Địa chỉ phải có ít nhất 5 ký tự.",
      );
      return;
    }

    if (parsedSportTypes.length === 0) {
      setSubmitError(
        "Vui lòng nhập ít nhất một môn thể thao.",
      );
      return;
    }

    try {
      setPending(true);

      const [newImageUrls, newVideoUrls] = await Promise.all([
        uploadFiles(images.map((item) => item.file)),
        uploadFiles(videos.map((item) => item.file)),
      ]);

      await api.patch(`/venues/${id}`, {
        name: name.trim(),
        address: address.trim(),
        description: description.trim() || undefined,
        sportTypes: parsedSportTypes,
        imageUrls: [...imageUrls, ...newImageUrls],
        videoUrls: [...videoUrls, ...newVideoUrls],
        openingHours: openingHours.map((hour) => ({
          weekday: hour.weekday,
          opensAt: hour.opensAt,
          closesAt: hour.closesAt,
          isClosed: hour.isClosed,
        })),
      });

      // Lưu danh sách sân con và giá.
      // Sân bị bỏ khỏi danh sách sẽ được chuyển sang inactive.
      await saveCourts(
        id,
        courts,
        originalCourts.current,
      );

      navigate("/owner/venues", {
        replace: true,
        state: {
          notice:
            "Đã cập nhật thông tin, giờ hoạt động, sân con và giá thành công.",
        },
      });
    } catch (error) {
      setSubmitError(
        `${getErrorMessage(error)} Nếu thông tin cụm sân đã được lưu một phần, hãy tải lại trang và kiểm tra trước khi lưu tiếp.`,
      );
    } finally {
      setPending(false);
    }
  }

  if (!id) {
    return (
      <section className="management-page">
        <p className="error-message">
          Đường dẫn không hợp lệ: thiếu ID cụm sân.
        </p>

        <Link
          to="/owner/venues"
          className="button button-muted"
        >
          ← Quay lại danh sách
        </Link>
      </section>
    );
  }

  if (venueResource.loading && !venue) {
    return (
      <section className="management-page">
        <p>Đang tải thông tin cụm sân...</p>
      </section>
    );
  }

  if (venueResource.error || !venue || !loadedData) {
    return (
      <section className="management-page">
        <div className="panel">
          <h2>Không thể tải cụm sân</h2>

          <p className="error-message">
            {getErrorMessage(
              venueResource.error ??
                new Error("Không tìm thấy cụm sân."),
            )}
          </p>

          <div className="form-actions">
            <button
              type="button"
              className="button button-primary"
              onClick={() => void venueResource.reload()}
            >
              Thử lại
            </button>

            <Link
              to="/owner/venues"
              className="button button-muted"
            >
              Quay lại danh sách
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="management-page venue-create-page venue-edit-page">
      <header className="management-hero">
        <div className="management-hero-copy">
          <p className="eyebrow">KHÔNG GIAN CHỦ SÂN</p>
          <h1>Chỉnh sửa cụm sân</h1>

          <p className="page-intro">
            Cập nhật thông tin, giờ hoạt động, sân con,
            giá thuê và tư liệu giới thiệu.
          </p>
        </div>

        <Link
          to="/owner/venues"
          className="button button-muted"
        >
          ← Quay lại danh sách
        </Link>
      </header>

      <form
        className="venue-registration-form venue-create-form"
        onSubmit={(event) => void handleSubmit(event)}
      >
        <section className="panel">
          <div className="panel-heading">
            <div>
              <span className="section-kicker">
                THÔNG TIN CƠ BẢN
              </span>
              <h2>Thông tin cụm sân</h2>
            </div>

            <span
              className={`status status-${venue.status.toLowerCase()}`}
            >
              {statusLabel[venue.status]}
            </span>
          </div>

          <div className="venue-form-fields">
            <label>
              Tên cụm sân <span className="required-mark">*</span>
              <input
                value={name}
                onChange={(event) =>
                  setName(event.target.value)
                }
                required
                minLength={2}
                maxLength={120}
                disabled={pending}
              />
            </label>

            <label>
              Địa chỉ <span className="required-mark">*</span>
              <input
                value={address}
                onChange={(event) =>
                  setAddress(event.target.value)
                }
                required
                minLength={5}
                maxLength={255}
                disabled={pending}
              />
            </label>

            <label>
              Môn thể thao <span className="required-mark">*</span>
              <input
                value={sportTypes}
                onChange={(event) =>
                  setSportTypes(event.target.value)
                }
                required
                placeholder="Bóng đá, Cầu lông, Tennis..."
                disabled={pending}
              />
              <small>
                Nhập nhiều môn thể thao, phân cách bằng dấu phẩy.
              </small>
            </label>

            <label>
              Mô tả
              <textarea
                value={description}
                onChange={(event) =>
                  setDescription(event.target.value)
                }
                rows={4}
                maxLength={2000}
                disabled={pending}
              />
            </label>
          </div>
        </section>

        {closureNotice && (
  <p className="success-message" role="status">
    {closureNotice}
  </p>
)}

<VenueScheduleFields
  openingHours={openingHours}
  onOpeningHoursChange={setOpeningHours}
  courts={courts}
  onCourtsChange={setCourts}
  onRequestClosure={handleRequestClosure}
  disabled={pending}
/>

        <section className="panel venue-media-section">
          <div className="media-section-heading">
            <div>
              <span className="section-kicker">
                HÌNH ẢNH VÀ VIDEO
              </span>
              <h2>Tư liệu giới thiệu cụm sân</h2>
              <p>
                Bạn có thể giữ, bỏ hoặc tải thêm tư liệu mới.
              </p>
            </div>

            <span className="media-count">
              {imageUrls.length + images.length}/{IMAGE_LIMIT} ảnh ·{" "}
              {videoUrls.length + videos.length}/{VIDEO_LIMIT} video
            </span>
          </div>

          {imageUrls.length > 0 && (
            <>
              <h3 className="existing-media-title">
                Ảnh hiện tại
              </h3>

              <div className="media-preview-grid">
                {imageUrls.map((url, index) => (
                  <figure
                    className="media-preview"
                    key={`${url}-${index}`}
                  >
                    <img
                      src={url}
                      alt={`Ảnh cụm sân ${index + 1}`}
                    />

                    <figcaption>
                      Ảnh hiện tại {index + 1}
                    </figcaption>

                    <button
                      type="button"
                      aria-label={`Bỏ ảnh hiện tại ${index + 1}`}
                      disabled={pending}
                      onClick={() =>
                        setImageUrls((previous) =>
                          previous.filter(
                            (_, i) => i !== index,
                          ),
                        )
                      }
                    >
                      ×
                    </button>
                  </figure>
                ))}
              </div>
            </>
          )}

          {videoUrls.length > 0 && (
            <>
              <h3 className="existing-media-title">
                Video hiện tại
              </h3>

              <div className="media-preview-grid">
                {videoUrls.map((url, index) => (
                  <figure
                    className="media-preview"
                    key={`${url}-${index}`}
                  >
                    <video
                      src={url}
                      controls
                      preload="metadata"
                    />

                    <figcaption>
                      Video hiện tại {index + 1}
                    </figcaption>

                    <button
                      type="button"
                      aria-label={`Bỏ video hiện tại ${index + 1}`}
                      disabled={pending}
                      onClick={() =>
                        setVideoUrls((previous) =>
                          previous.filter(
                            (_, i) => i !== index,
                          ),
                        )
                      }
                    >
                      ×
                    </button>
                  </figure>
                ))}
              </div>
            </>
          )}

          <div className="media-upload-grid">
            <label className="media-dropzone">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                multiple
                disabled={
                  pending ||
                  imageUrls.length + images.length >= IMAGE_LIMIT
                }
                onChange={(event) => {
                  addFiles(
                    event.currentTarget.files,
                    "image",
                  );
                  event.currentTarget.value = "";
                }}
              />

              <span className="upload-icon" aria-hidden="true">
                ▧
              </span>

              <strong>Thêm hình ảnh</strong>

              <small>
                JPEG, PNG, WebP, GIF · tối đa 10 MB/ảnh
              </small>

              <span className="upload-action">
                Chọn ảnh
              </span>
            </label>

            <label className="media-dropzone">
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                multiple
                disabled={
                  pending ||
                  videoUrls.length + videos.length >= VIDEO_LIMIT
                }
                onChange={(event) => {
                  addFiles(
                    event.currentTarget.files,
                    "video",
                  );
                  event.currentTarget.value = "";
                }}
              />

              <span className="upload-icon" aria-hidden="true">
                ▷
              </span>

              <strong>Thêm video</strong>

              <small>
                MP4, WebM, MOV · tối đa 100 MB/video
              </small>

              <span className="upload-action">
                Chọn video
              </span>
            </label>
          </div>

          {(images.length > 0 || videos.length > 0) && (
            <>
              <h3 className="existing-media-title">
                Tệp mới đã chọn
              </h3>

              <div className="media-preview-grid">
                {images.map(({ file, url }, index) => (
                  <figure
                    className="media-preview"
                    key={`${file.name}-${index}`}
                  >
                    <img src={url} alt={file.name} />

                    <figcaption>{file.name}</figcaption>

                    <button
                      type="button"
                      aria-label={`Bỏ ${file.name}`}
                      disabled={pending}
                      onClick={() =>
                        removeNewFile("image", index)
                      }
                    >
                      ×
                    </button>
                  </figure>
                ))}

                {videos.map(({ file, url }, index) => (
                  <figure
                    className="media-preview"
                    key={`${file.name}-${index}`}
                  >
                    <video
                      src={url}
                      controls
                      preload="metadata"
                    />

                    <figcaption>{file.name}</figcaption>

                    <button
                      type="button"
                      aria-label={`Bỏ ${file.name}`}
                      disabled={pending}
                      onClick={() =>
                        removeNewFile("video", index)
                      }
                    >
                      ×
                    </button>
                  </figure>
                ))}
              </div>
            </>
          )}

          {fileError && (
            <p className="error-message" role="alert">
              {fileError}
            </p>
          )}
        </section>

        {submitError && (
          <p className="error-message" role="alert">
            {submitError}
          </p>
        )}

        <div className="venue-create-footer">
          <p>
            Các thay đổi sẽ được lưu vào cụm sân hiện tại.
          </p>

          <div className="venue-footer-actions">
            <Link
              to="/owner/venues"
              className="button button-muted"
              aria-disabled={pending}
            >
              Hủy
            </Link>

            <button
              type="submit"
              className="button button-primary"
              disabled={pending}
            >
              {pending
                ? "Đang cập nhật..."
                : "✓ Cập nhật cụm sân"}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
