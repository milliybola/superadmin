import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import apiClient from '@/core/api/client';
import { ENDPOINTS } from '@/core/config/constants';
import { createResource } from '@/shared/api/resource';
import { createResourceHooks } from '@/shared/hooks/useResource';

const R = ENDPOINTS.ADMIN.RIDES;

// ── Sozlamalar va statistika ─────────────────────────────────────────────────

export interface RideSettings {
  taxi_enabled: boolean;
  intercity_enabled: boolean;
  parcel_enabled: boolean;
  city_base_fare: number;
  city_base_km: string;
  city_per_km: number;
  city_min_fare: number;
  round_to: number;
  city_max_km: number;
  road_factor: string;
  avg_speed_kmh: number;
  parcel_factor_small: string;
  parcel_factor_medium: string;
  parcel_factor_large: string;
  parcel_factor_trunk: string;
  offer_batch_size: number;
  offer_timeout_sec: number;
  search_timeout_sec: number;
  offer_radius_km: string;
  sos_phone: string;
  driver_cancel_limit_30d: number;
  women_surcharge: number;
  updated_at: string;
}

export interface RideStats {
  sections: { taxi: boolean; intercity: boolean; parcel: boolean };
  drivers: { pending: number; approved: number; rejected: number; blocked: number; online: number };
  today: { orders: number; completed: number; cancelled: number; expired: number; by_kind: Record<string, number> };
  active_orders: number;
  upcoming_trips: number;
}

export const useRideSettings = () =>
  useQuery({ queryKey: ['rides', 'settings'], queryFn: async (): Promise<RideSettings> => (await apiClient.get(`${R}settings/`)).data });

export const useRideStats = () =>
  useQuery({ queryKey: ['rides', 'stats'], queryFn: async (): Promise<RideStats> => (await apiClient.get(`${R}stats/`)).data, refetchInterval: 30_000 });

export const useSaveRideSettings = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: Partial<RideSettings>): Promise<RideSettings> => (await apiClient.patch(`${R}settings/`, body)).data,
    onSuccess: (data) => {
      qc.setQueryData(['rides', 'settings'], data);
      qc.invalidateQueries({ queryKey: ['rides', 'stats'] });
      toast.success('Saqlandi');
    },
  });
};

/** Server formulasi bilan bir xil (apps/rides/pricing.py) — faqat oldindan ko'rish uchun */
export function previewCityFare(s: RideSettings, km: number): number {
  const step = Math.max(1, s.round_to);
  const up = (v: number) => Math.ceil(v / step) * step;
  const raw = s.city_base_fare + Math.max(0, km - Number(s.city_base_km)) * s.city_per_km;
  return Math.max(up(raw), up(s.city_min_fare));
}

// ── Shaharlar va yo'nalishlar ────────────────────────────────────────────────

export interface RideCity { id: number; name: string; region: string; lat: string; lng: string; is_home: boolean; is_active: boolean; sort_order: number }

export interface RideRoute {
  id: number;
  city_a: number;
  city_a_name: string;
  city_b: number;
  city_b_name: string;
  distance_km: number;
  duration_min: number;
  seat_price_min: number;
  seat_price_max: number;
  seat_price_recommended: number;
  parcel_price_recommended: number;
  is_active: boolean;
}

export interface RideTariff {
  id: number; code: string; name: string; description: string; seats: number;
  base_fare: number; base_km: string; per_km: number; min_fare: number;
  is_active: boolean; sort_order: number; drivers_count: number;
}
export const rideTariffsApi = createResource<RideTariff>(`${R}tariffs/`);
export const rideTariffHooks = createResourceHooks('ride-tariffs', rideTariffsApi);

export function previewTariffFare(t: Pick<RideTariff, 'base_fare' | 'base_km' | 'per_km' | 'min_fare'>, km: number, roundTo: number): number {
  const step = Math.max(1, roundTo);
  const raw = t.base_fare + Math.max(0, km - Number(t.base_km)) * t.per_km;
  return Math.max(Math.ceil(raw / step) * step, Math.ceil(t.min_fare / step) * step);
}

export const rideCitiesApi = createResource<RideCity>(`${R}cities/`);
export const rideCityHooks = createResourceHooks('ride-cities', rideCitiesApi);
export const rideRoutesApi = createResource<RideRoute>(`${R}routes/`);
export const rideRouteHooks = createResourceHooks('ride-routes', rideRoutesApi);

// ── Haydovchilar ─────────────────────────────────────────────────────────────

export type DriverStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'BLOCKED';
export type DocType = 'LICENSE' | 'TECH_PASSPORT' | 'CAR_FRONT' | 'CAR_SIDE' | 'SELFIE';

export const DOC_TYPES: { value: DocType; label: string; required: boolean }[] = [
  { value: 'LICENSE', label: 'Haydovchilik guvohnomasi', required: true },
  { value: 'TECH_PASSPORT', label: 'Tex-pasport', required: true },
  { value: 'CAR_FRONT', label: 'Mashina oldidan', required: true },
  { value: 'CAR_SIDE', label: 'Mashina yonidan', required: false },
  { value: 'SELFIE', label: 'Selfi', required: true },
];

export const DRIVER_STATUSES: { value: DriverStatus; label: string; tone: 'warning' | 'success' | 'danger' | 'muted' }[] = [
  { value: 'PENDING', label: "Ko'rib chiqilmoqda", tone: 'warning' },
  { value: 'APPROVED', label: 'Tasdiqlangan', tone: 'success' },
  { value: 'REJECTED', label: 'Rad etilgan', tone: 'danger' },
  { value: 'BLOCKED', label: 'Bloklangan', tone: 'muted' },
];

export interface DriverDocument { id: number; doc_type: DocType; doc_type_label: string; status: 'pending' | 'approved' | 'rejected'; note: string; expires_at: string | null; created_at: string }

export interface TaxiDriver {
  uuid: string;
  courier_id: number;
  full_name: string;
  phone: string;
  status: DriverStatus;
  status_label: string;
  car_model: string;
  car_color: string;
  car_year: number | null;
  plate: string;
  seats: number;
  has_ac: boolean;
  does_city_taxi: boolean;
  does_intercity: boolean;
  does_parcel: boolean;
  takes_economy: boolean;
  tariffs: number[];
  is_female: boolean;
  review_note: string;
  reviewed_at: string | null;
  reviewed_by_name: string;
  is_online: boolean;
  last_seen_at: string | null;
  rating: string;
  rating_count: number;
  trips_count: number;
  documents: DriverDocument[];
  missing_documents: DocType[];
  created_at: string;
}

export const ridesDriversApi = createResource<TaxiDriver>(`${R}drivers/`);
export const rideDriverHooks = createResourceHooks('ride-drivers', ridesDriversApi);

export const driverDocsApi = {
  upload: async (uuid: string, docType: DocType, file: File): Promise<TaxiDriver> => {
    const fd = new FormData();
    fd.append('doc_type', docType);
    fd.append('file', file);
    return (await apiClient.post(`${R}drivers/${uuid}/documents/`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })).data;
  },
  review: async (uuid: string, id: number, body: { status: 'approved' | 'rejected'; note?: string }): Promise<TaxiDriver> =>
    (await apiClient.post(`${R}drivers/${uuid}/documents/${id}/review/`, body)).data,
  /** JWT bilan olinadi (oddiy <img src> token yubormaydi) — blob URL */
  blob: async (uuid: string, id: number): Promise<{ url: string; type: string }> => {
    const res = await apiClient.get(`${R}drivers/${uuid}/documents/${id}/file/`, { responseType: 'blob' });
    return { url: URL.createObjectURL(res.data as Blob), type: (res.data as Blob).type };
  },
};

// ── Buyurtmalar va qatnovlar ─────────────────────────────────────────────────

export type OrderKind = 'CITY_TAXI' | 'CITY_PARCEL' | 'INTERCITY_REQUEST' | 'INTERCITY_PARCEL';
export type OrderStatus = 'SEARCHING' | 'ACCEPTED' | 'ARRIVED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED';

export const ORDER_STATUSES: { value: OrderStatus; label: string; tone: 'warning' | 'info' | 'primary' | 'success' | 'danger' | 'muted' }[] = [
  { value: 'SEARCHING', label: 'Haydovchi qidirilmoqda', tone: 'warning' },
  { value: 'ACCEPTED', label: "Haydovchi yo'lda", tone: 'info' },
  { value: 'ARRIVED', label: 'Yetib keldi', tone: 'info' },
  { value: 'IN_PROGRESS', label: "Yo'lda", tone: 'primary' },
  { value: 'COMPLETED', label: 'Yakunlandi', tone: 'success' },
  { value: 'CANCELLED', label: 'Bekor qilindi', tone: 'danger' },
  { value: 'EXPIRED', label: 'Haydovchi topilmadi', tone: 'muted' },
];

export interface DriverShort { uuid: string; full_name: string; phone: string; car_model: string; car_color: string; plate: string }

export interface RideEvent { actor: string; actor_name: string; from_status: string; to_status: string; note: string; created_at: string }

export interface RideOrder {
  tariff_name: string;
  women_only: boolean;
  uuid: string;
  id: number;
  kind: OrderKind;
  kind_label: string;
  status: OrderStatus;
  status_label: string;
  customer_name: string;
  customer_phone: string;
  from_address: string;
  to_address: string;
  from_city_name: string | null;
  to_city_name: string | null;
  distance_km: string | null;
  duration_min: number | null;
  price: number;
  comment: string;
  seats: number;
  luggage: string;
  window_from: string | null;
  window_until: string | null;
  parcel_size: string | null;
  parcel_size_label: string | null;
  parcel_description: string;
  receiver_name: string;
  receiver_phone: string;
  driver: DriverShort | null;
  accepted_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  cancelled_by: string;
  cancel_reason: string;
  customer_rating: number | null;
  customer_review: string;
  created_at: string;
  events?: RideEvent[];
  offers?: { driver: DriverShort; status: string; status_label: string; distance_km: string | null; created_at: string }[];
}

export const rideOrdersApi = createResource<RideOrder>(`${R}orders/`);
export const rideOrderHooks = createResourceHooks('ride-orders', rideOrdersApi);

export interface RideBooking {
  uuid: string; customer_name: string; customer_phone: string; seats: number; seat_labels: string[]; whole_car: boolean;
  price: number; status: string; status_label: string; pickup_address: string; drop_address: string; created_at: string;
}

export interface RideTrip {
  uuid: string;
  id: number;
  status: 'OPEN' | 'DEPARTED' | 'COMPLETED' | 'CANCELLED';
  status_label: string;
  from_city_name: string;
  to_city_name: string;
  departure_at: string;
  seats_total: number;
  seats_taken: number;
  seat_price: number;
  accepts_parcels: boolean;
  has_ac: boolean;
  instant_booking: boolean;
  note: string;
  cancel_reason: string;
  driver: DriverShort;
  created_at: string;
  bookings?: RideBooking[];
  parcels?: RideOrder[];
}

export const rideTripsApi = createResource<RideTrip>(`${R}trips/`);
export const rideTripHooks = createResourceHooks('ride-trips', rideTripsApi);
