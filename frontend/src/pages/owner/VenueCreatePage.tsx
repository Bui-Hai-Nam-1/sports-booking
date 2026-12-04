
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";

import { api } from "../../lib/api";
import type { Venue } from "../../types/venue";
import {
  VenueScheduleFields,
  createDefaultOpeningHours,
  type OpeningHourForm,
  type CourtForm,
} from "../../components/owner/VenueScheduleFields";

interface PreviewFile {
  file: File;
  url: string;
}

const IMAGE_LIMIT = 12;
const VIDEO_LIMIT = 3;
const IMAGE_MAX_SIZE = 10 * 1024 * 1024;
const VIDEO_MAX_SIZE = 100 * 1024 * 1024;

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];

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

  return error instanceof Error
    ? error.message
    : "Đã xảy ra lỗi. Vui lòng thử lại.";
}

// Tạo các sân con cùng giá cố định và khung giờ hoạt động.
async function saveNewVenueCourts(
  venueId: string,
  courts: CourtForm[],
) {
  for (const court of courts) {
    const { data } = await api.post<{ id: string }>(
      `/venues/${venueId}/courts`,
      {
        name: court.name.trim(),
        sportType: court.sportType.trim(),
        pricePerHour: Number(court.pricePerHour),
        operatingWindows: court.operatingWindows.map((window) => ({
          opensAt: window.opensAt,
          closesAt: window.closesAt,
        })),
      },
    );

    if (!data.id) {
      throw new Error(
        `Không lấy được ID của sân "${court.name}".`,
      );
    }
  }
}

export function VenueCreatePage() {
  const navigate = useNavigate();

  const [images, setImages] = useState<PreviewFile[]>([]);
  const [videos, setVideos] = useState<PreviewFile[]>([]);

  const [fileError, setFileError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [pending, setPending] = useState(false);

  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [sportTypes, setSportTypes] = useState("");
  const [description, setDescription] = useState("");

  const [openingHours, setOpeningHours] = useState<OpeningHourForm[]>(
    createDefaultOpeningHours(),
  );

  const [courts, setCourts] = useState<CourtForm[]>([]);

  const previewUrls = useRef<string[]>([]);

  useEffect(() => {
    return () => {
      previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  function addFiles(
    files: FileList | null,
    kind: "image" | "video",
  ) {
    if (!files) return;

    setFileError("");

    const current = kind === "image" ? images : videos;
    const limit = kind === "image" ? IMAGE_LIMIT : VIDEO_LIMIT;
    const maxSize = kind === "image" ? IMAGE_MAX_SIZE : VIDEO_MAX_SIZE;
    const allowedTypes = kind === "image" ? IMAGE_TYPES : VIDEO_TYPES;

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

      if (current.length + additions.length >= limit) {
        setFileError(
          kind === "image"
            ? `Chỉ được tải tối đa ${IMAGE_LIMIT} ảnh.`
            : `Chỉ được tải tối đa ${VIDEO_LIMIT} video.`,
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

  function removeFile(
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

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setSubmitError("");
    setFileError("");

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

    // Kiểm tra giờ hoạt động của cụm sân.
    if (openingHours.length > 7) {
      setSubmitError(
        "Thông tin giờ hoạt động không hợp lệ.",
      );
      return;
    }

    // Kiểm tra thông tin từng sân con.
    for (const court of courts) {
      if (!court.name.trim() || !court.sportType.trim()) {
        setSubmitError(
          "Vui lòng nhập tên và môn thể thao cho tất cả sân con.",
        );
        return;
      }

      const price = Number(court.pricePerHour);

      if (!Number.isFinite(price) || price <= 0) {
        setSubmitError(
          `Giá thuê của sân "${court.name}" phải lớn hơn 0.`,
        );
        return;
      }

      if (court.operatingWindows.length === 0) {
        setSubmitError(
          `Sân "${court.name}" cần có ít nhất một khung giờ hoạt động.`,
        );
        return;
      }

      const sortedWindows = [...court.operatingWindows].sort(
        (a, b) => a.opensAt.localeCompare(b.opensAt),
      );

      for (let i = 0; i < sortedWindows.length; i++) {
        const window = sortedWindows[i];

        if (
          !window.opensAt ||
          !window.closesAt ||
          window.opensAt >= window.closesAt
        ) {
          setSubmitError(
            `Khung giờ hoạt động của sân "${court.name}" không hợp lệ.`,
          );
          return;
        }

        if (
          i > 0 &&
          sortedWindows[i - 1].closesAt > window.opensAt
        ) {
          setSubmitError(
            `Các khung giờ hoạt động của sân "${court.name}" không được chồng lấn.`,
          );
          return;
        }
      }
    }

    let createdVenueId: string | undefined;

    try {
      setPending(true);

      const [imageUrls, videoUrls] = await Promise.all([
        uploadFiles(images.map(({ file }) => file)),
        uploadFiles(videos.map(({ file }) => file)),
      ]);

      // Tạo cụm sân và lưu giờ hoạt động.
      const { data: createdVenue } = await api.post<Venue>(
        "/venues",
        {
          name: name.trim(),
          address: address.trim(),
          description: description.trim() || undefined,
          sportTypes: parsedSportTypes,
          imageUrls,
          videoUrls,
          openingHours,
        },
      );

      createdVenueId = createdVenue.id;

      // Tạo sân con với giá cố định và khung giờ riêng.
      await saveNewVenueCourts(createdVenue.id, courts);

      navigate("/owner/venues", {
        replace: true,
        state: {
          notice:
            "Đã gửi yêu cầu đăng ký cụm sân cùng giờ hoạt động, sân con và giá. Vui lòng chờ quản trị viên xét duyệt.",
        },
      });
    } catch (error) {
      const message = getErrorMessage(error);

      if (createdVenueId) {
        setSubmitError(
          `Cụm sân đã được tạo nhưng có lỗi khi lưu sân con hoặc giá: ${message} Bạn có thể mở trang chỉnh sửa cụm sân để kiểm tra và bổ sung.`,
        );
      } else {
        setSubmitError(message);
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="management-page venue-create-page venue-edit-page">
      <header className="management-hero">
        <div className="management-hero-copy">
          <p className="eyebrow">KHÔNG GIAN CHỦ SÂN</p>
          <h1>Đăng ký cụm sân mới</h1>
          <p className="page-intro">
            Nhập thông tin địa điểm, giờ hoạt động, sân con và giá thuê để gửi yêu cầu xét duyệt.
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
          </div>

          <div className="venue-form-fields">
            <label>
              Tên cụm sân <span className="required-mark">*</span>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                minLength={2}
                maxLength={120}
                placeholder="Ví dụ: Sân thể thao Thanh Xuân"
                disabled={pending}
              />
            </label>

            <label>
              Địa chỉ <span className="required-mark">*</span>
              <input
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                required
                minLength={5}
                maxLength={255}
                placeholder="Số nhà, đường, quận/huyện, tỉnh/thành"
                disabled={pending}
              />
            </label>

            <label>
              Môn thể thao <span className="required-mark">*</span>
              <input
                value={sportTypes}
                onChange={(event) => setSportTypes(event.target.value)}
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
                onChange={(event) => setDescription(event.target.value)}
                rows={4}
                maxLength={2000}
                placeholder="Mô tả tiện ích và thông tin nổi bật của cụm sân."
                disabled={pending}
              />
            </label>
          </div>
        </section>

        <VenueScheduleFields
  openingHours={openingHours}
  onOpeningHoursChange={setOpeningHours}
  courts={courts}
  onCourtsChange={setCourts}
  onRequestClosure={async () => {}}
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
                Ảnh và video giúp khách hàng nhận biết địa điểm.
              </p>
            </div>

            <span className="media-count">
              {images.length}/{IMAGE_LIMIT} ảnh · {videos.length}/{VIDEO_LIMIT} video
            </span>
          </div>

          <div className="media-upload-grid">
            <label className="media-dropzone">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                multiple
                disabled={pending || images.length >= IMAGE_LIMIT}
                onChange={(event) => {
                  addFiles(event.currentTarget.files, "image");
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
              <span className="upload-action">Chọn ảnh</span>
            </label>

            <label className="media-dropzone">
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                multiple
                disabled={pending || videos.length >= VIDEO_LIMIT}
                onChange={(event) => {
                  addFiles(event.currentTarget.files, "video");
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
              <span className="upload-action">Chọn video</span>
            </label>
          </div>

          {(images.length > 0 || videos.length > 0) && (
            <div className="media-preview-grid">
              {images.map(({ file, url }, index) => (
                <figure
                  className="media-preview"
                  key={`${file.name}-${file.lastModified}-${index}`}
                >
                  <img src={url} alt={file.name} />
                  <figcaption>{file.name}</figcaption>
                  <button
                    type="button"
                    aria-label={`Xóa ${file.name}`}
                    disabled={pending}
                    onClick={() => removeFile("image", index)}
                  >
                    ×
                  </button>
                </figure>
              ))}

              {videos.map(({ file, url }, index) => (
                <figure
                  className="media-preview"
                  key={`${file.name}-${file.lastModified}-${index}`}
                >
                  <video
                    src={url}
                    controls
                    preload="metadata"
                    aria-label={file.name}
                  />
                  <figcaption>{file.name}</figcaption>
                  <button
                    type="button"
                    aria-label={`Xóa ${file.name}`}
                    disabled={pending}
                    onClick={() => removeFile("video", index)}
                  >
                    ×
                  </button>
                </figure>
              ))}
            </div>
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
            Sau khi gửi, cụm sân sẽ ở trạng thái chờ quản trị viên xét duyệt.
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
                ? "Đang tải tệp và lưu thông tin..."
                : "Gửi yêu cầu xét duyệt"}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
