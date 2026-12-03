
import { api } from "./api";
import type {
  OpeningHourForm,
  CourtForm,
} from "../components/owner/VenueScheduleFields";

export async function saveVenueConfiguration(
  venueId: string,
  _openingHours: OpeningHourForm[],
  courts: CourtForm[],
  _previousCourts: CourtForm[] = [],
) {
  // Không tự động xóa hoặc ngừng hoạt động sân cũ.
  // Sân đã tồn tại chỉ được cập nhật thông tin.

  for (const court of courts) {
    const payload = {
      name: court.name.trim(),
      sportType: court.sportType.trim(),
      pricePerHour: Number(court.pricePerHour),
      operatingWindows: court.operatingWindows.map((window) => ({
        opensAt: window.opensAt,
        closesAt: window.closesAt,
      })),
    };

    if (court.id) {
      await api.patch(`/venues/courts/${court.id}`, payload);
    } else {
      await api.post(`/venues/${venueId}/courts`, payload);
    }
  }
}
