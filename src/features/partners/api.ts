import apiClient from '@/core/api/client';
import { ENDPOINTS } from '@/core/config/constants';
import { createResource } from '@/shared/api/resource';
import { createResourceHooks } from '@/shared/hooks/useResource';

export interface Cuisine {
  uuid: string;
  name: string;
  order?: number;
  is_active?: boolean;
  partners_count?: number;
}

export interface Commission {
  commission_type: 'percentage' | 'fixed';
  percentage: number | null;
  fixed_amount: number | null;
}

export type ShopKind = 'GROCERY' | 'MARKET';

export interface PartnerListItem {
  uuid: string;
  name: string;
  partner_type: 'RESTAURANT' | 'SHOP';
  /** Do'kon yo'nalishi: oziq-ovqat yoki MilliyMarket (restoranda doim GROCERY) */
  shop_kind: ShopKind;
  /** MilliyMarket: necha kunda yetkazadi (0 — bugun, 1 — ertaga). null — daqiqada */
  delivery_days: number | null;
  /** MilliyMarket qaytarish: 0 — qaytarilmaydi, N — N kun ichida; null — ko'rsatilmaydi */
  return_days?: number | null;
  return_note?: string;
  phone: string;
  /** Mijozlar uchun bog'lanish telefoni (login raqamidan mustaqil; bo'sh — mijozga ko'rsatilmaydi) */
  contact_phone?: string;
  address: string;
  logo: string | null;
  rating: number;
  is_active: boolean;
  is_open: boolean;
  is_blocked: boolean;
  cuisines: Cuisine[];
  filials_count: number;
  orders_count: number;
  revenue: number;
  delivery_time_minutes: number;
  prep_deadline_minutes?: number;
  max_active_orders: number;
  service_type: string;
  tariff: { uuid: string; code: string; name: string } | null;
  service_amount: string;
  created_at: string;
}

export interface FilialBrief {
  uuid: string;
  filial_name: string;
  filial_status: string;
  address: string;
  phone: string;
  is_main: boolean;
}

export interface PartnerDetail extends PartnerListItem {
  description: string;
  email: string | null;
  slug: string;
  banner: string | null;
  location_lat: number;
  location_long: number;
  min_order_amount: number;
  max_order_amount: number | null;
  free_delivery_threshold: number | null;
  delivery_fee: number;
  telegram_group_id: string | null;
  owner: { uuid: string; full_name: string; phone: string } | null;
  commission: Commission | null;
  filials: FilialBrief[];
  staff_count: number;
  stats: { orders: number; delivered: number; cancelled: number; revenue: number };
  tariff_info: TariffUsage;
}

export interface Filial {
  uuid: string;
  partner: string;
  partner_name: string;
  filial_name: string;
  filial_status: 'ACTIVE' | 'INACTIVE' | 'CLOSED';
  address: string;
  phone: string;
  location_lat: number | null;
  location_long: number | null;
  manager: string | null;
  manager_name: string | null;
  is_main: boolean;
}

export interface OpeningHours {
  mon: boolean; tue: boolean; wed: boolean; thu: boolean; fri: boolean; sat: boolean; sun: boolean;
  from_hour: string;
  to_hour: string;
}

export interface Staff {
  uuid: string;
  partner: string;
  partner_name: string;
  role: 'manager' | 'cashier' | 'waiter';
  name: string;
  phone: string;
  is_active: boolean;
  home_filial: string | null;
  home_filial_name: string | null;
  created_at: string;
}

export interface Tariff {
  uuid: string;
  code: string;
  name: string;
  description: string;
  price_monthly: number;
  /** aksiyagacha (chizilgan) narx; 0 bo'lsa ko'rsatilmaydi */
  price_monthly_original: number;
  allow_pickup: boolean;
  allow_dine_in: boolean;
  /** stol QR menyusi (mijoz telefondan buyurtma beradi); zal yoqilgan bo'lishi kerak */
  allow_qr_menu: boolean;
  /** null — cheksiz. `tables_per_filial` bo'lsa — har filialga */
  max_tables: number | null;
  tables_per_filial: boolean;
  max_filials: number | null;
  max_products: number | null;
  max_couriers: number | null;
  /** oyiga bepul MilliyGo buyurtmalari; null — cheksiz */
  free_orders_monthly: number | null;
  /** kvotadan ortgan har buyurtma narxi (so'm) */
  extra_order_fee: number;
  /** mijoz ro'yxatida ustuvorlik (katta son — oldinroq) */
  listing_priority: number;
  priority_support: boolean;
  is_default: boolean;
  is_active: boolean;
  order: number;
  partners_count: number;
}

/** Hamkorning joriy tarifi va foydalanishi (filial/stol soni) */
export interface TariffUsage {
  code: string;
  name: string;
  restricted: boolean;
  allow_pickup: boolean;
  allow_dine_in: boolean;
  /** stol QR menyusi (mijoz telefondan buyurtma beradi); zal yoqilgan bo'lishi kerak */
  allow_qr_menu: boolean;
  max_tables: number | null;
  max_filials: number | null;
  usage: { tables: number; filials: number };
}

export const tariffsApi = createResource<Tariff>(ENDPOINTS.ADMIN.TARIFFS);
export const tariffHooks = createResourceHooks('tariffs', tariffsApi);

export const partnersApi = createResource<PartnerListItem, PartnerDetail>(ENDPOINTS.ADMIN.PARTNERS);
export const filialsApi = createResource<Filial>(ENDPOINTS.ADMIN.FILIALS);
export const staffApi = createResource<Staff>(ENDPOINTS.ADMIN.STAFF);
export const cuisinesApi = createResource<Cuisine>(ENDPOINTS.ADMIN.CUISINES);

export const getOpeningHours = async (filial: string): Promise<OpeningHours> =>
  (await apiClient.get(`${ENDPOINTS.ADMIN.FILIALS}${filial}/opening-hours/`)).data;

export const partnerHooks = createResourceHooks('partners', partnersApi);
export const filialHooks = createResourceHooks('filials', filialsApi);
export const staffHooks = createResourceHooks('staff', staffApi);
export const cuisineHooks = createResourceHooks('cuisines', cuisinesApi);

/** Smena (faqat o'qish): pul hamkor smena hisoboti bilan bir manbadan. `difference` = haqiqiy − kutilgan naqd */
export interface Shift {
  uuid: string;
  partner_uuid: string;
  partner_name: string;
  filial_uuid: string | null;
  filial_name: string | null;
  status: 'OPEN' | 'CLOSED';
  opened_at: string;
  closed_at: string | null;
  opened_by_name: string;
  closed_by_name: string | null;
  opening_balance: string;
  expected_closing_balance: string;
  closing_balance: string | null;
  difference: string | null;
  total_orders_count: number;
  total_revenue: string;
  cash_revenue: string;
  card_revenue: string;
  unpaid_orders_count: number;
  unpaid_total: string;
}

export const shiftsApi = createResource<Shift>(ENDPOINTS.ADMIN.SHIFTS);
export const shiftHooks = createResourceHooks('shifts', shiftsApi);
