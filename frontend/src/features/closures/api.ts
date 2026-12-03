
import { api } from '../../lib/api';

export type ClosureStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type RefundStatus =
  | 'REQUESTED'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'REJECTED';

export interface CourtClosureRequest {
  id: string;
  courtId: string;
  requestedById: string;
  reviewedById?: string | null;
  reason: string;
  adminNote?: string | null;
  status: ClosureStatus;
  reviewedAt?: string | null;
  createdAt: string;
  court?: {
    id: string;
    name: string;
    isActive: boolean;
    venue?: {
      id: string;
      name: string;
      owner?: {
        id: string;
        fullName: string;
        email: string;
      };
    };
  };
  requestedBy?: {
    id: string;
    fullName: string;
    email: string;
  };
  reviewedBy?: {
    id: string;
    fullName: string;
    email: string;
  } | null;
}

export interface Refund {
  id: string;
  bookingId: string;
  closureRequestId: string;
  amount: string | number;
  reason: string;
  status: RefundStatus;
  processedById?: string | null;
  transactionReference?: string | null;
  processedAt?: string | null;
  createdAt: string;
  booking?: {
    id: string;
    startAt: string;
    endAt: string;
    totalPrice: string | number;
    status: string;
    user?: {
      id: string;
      fullName: string;
      email: string;
    };
    court?: {
      id: string;
      name: string;
      venue?: {
        id: string;
        name: string;
      };
    };
    bookingOrder?: {
      id: string;
    } | null;
  };
  closureRequest?: {
    id: string;
    reason: string;
    status: ClosureStatus;
  };
  processedBy?: {
    id: string;
    fullName: string;
    email: string;
  } | null;
}

export async function fetchClosureRequests(
  status?: ClosureStatus,
): Promise<CourtClosureRequest[]> {
  const res = await api.get('/courts/admin/closure-requests', {
    params: status ? { status } : {},
  });
  return res.data;
}

export async function reviewClosureRequest(
  id: string,
  data: {
    status: 'APPROVED' | 'REJECTED';
    adminNote?: string;
  },
) {
  const res = await api.patch(
    `/courts/admin/closure-requests/${id}/review`,
    data,
  );
  return res.data;
}

export async function fetchRefunds(
  status?: RefundStatus,
): Promise<Refund[]> {
  const res = await api.get('/courts/admin/refunds', {
    params: status ? { status } : {},
  });
  return res.data;
}

export async function processRefund(
  id: string,
  data: {
    status: 'COMPLETED' | 'REJECTED';
    transactionReference?: string;
  },
) {
  const res = await api.patch(
    `/courts/admin/refunds/${id}/process`,
    data,
  );
  return res.data;
}
