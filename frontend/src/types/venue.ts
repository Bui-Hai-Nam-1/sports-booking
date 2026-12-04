
export type VenueStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface Court {
  id: string;
  name: string;
  sportType: string;
  isActive: boolean;
}

export interface Venue {
  id: string;
  name: string;
  address: string;
  description: string | null;
  imageUrls: string[];
  videoUrls: string[];
  sportTypes: string[];
  status: VenueStatus;
  isActive: boolean;
  courts?: Court[];
}

// Giữ type legacy để tương thích dữ liệu/API cũ.
// Không sử dụng trong giao diện cấu hình mới.
export interface OpeningHour {
  weekday: number;
  opensAt: string;
  closesAt: string;
  isClosed: boolean;
}

export interface PricingRule {
  id: string;
  pricePerHour: string | number;
  startsAt: string;
  endsAt: string;
}

export interface MaintenanceBlock {
  id: string;
  startAt: string;
  endAt: string;
  reason: string;
}
