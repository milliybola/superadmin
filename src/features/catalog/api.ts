import apiClient from '@/core/api/client';
import { ENDPOINTS } from '@/core/config/constants';
import { createResource } from '@/shared/api/resource';
import { createResourceHooks } from '@/shared/hooks/useResource';

export interface Category {
  uuid: string;
  name: string;
  partner_type: 'RESTAURANT' | 'SHOP';
  /** Do'kon kategoriyasi yo'nalishi: oziq-ovqat yoki MilliyMarket (restoranda doim GROCERY) */
  shop_kind: 'GROCERY' | 'MARKET';
  category_type: 'main' | 'extra';
  /** Ota kategoriya uuid'si (subkategoriya bo'lsa); faqat 2 daraja */
  parent: string | null;
  parent_name: string | null;
  children_count: number;
  /** Xususiyatlar shablonidagi maydonlar soni (o'ziniki) */
  attributes_count: number;
  description: string | null;
  is_active: boolean;
  logo: string | null;
  partners_count: number;
  created_at: string;
}

export interface LibraryImage {
  uuid: string;
  name: string;
  keywords: string;
  image: string;
  partner_type: 'ALL' | 'RESTAURANT' | 'SHOP';
  is_active: boolean;
  created_at: string;
}

export interface ProductListItem {
  uuid: string;
  name: string;
  partner: { uuid: string; name: string; type: string } | null;
  category: string | null;
  image: string | null;
  price: number;
  sale_price: number | null;
  discount: number;
  unit: 'PIECE' | 'KG';
  kind: 'SINGLE' | 'SET';
  brand: string;
  status: 'PENDING' | 'ACTIVE' | 'DELETED';
  is_active: boolean;
  is_available: boolean;
  created_at: string;
}

export interface ProductDetail extends ProductListItem {
  description: string;
  barcode: string;
  sku: string;
  step: number;
  min_quantity: number;
  images: { url: string; is_main: boolean; is_active: boolean }[];
  packagings: { name: string; multiplier: number; price: number; is_active: boolean }[];
  option_groups: { name: string; min_select: number; max_select: number; options: { name: string; price_delta: number; is_available: boolean }[] }[];
  set_items: { product: string; quantity: number }[];
  stock: { filial: string; quantity: number; price: number; is_available: boolean }[];
  /** Fiskal chek (OFD) uchun soliq klassifikatori; null — kiritilmagan */
  fiscal: ProductFiscal | null;
}

export interface ProductFiscal {
  mxik_code: string;
  package_code: string;
  units: number | null;
  vat_percent: number;
}

export const saveProductFiscal = async (uuid: string, body: ProductFiscal): Promise<ProductDetail> =>
  (await apiClient.post(`${ENDPOINTS.ADMIN.PRODUCTS}${uuid}/fiscal/`, body)).data;

export const categoriesApi = createResource<Category>(ENDPOINTS.ADMIN.CATEGORIES);
export const libraryApi = createResource<LibraryImage>(ENDPOINTS.ADMIN.IMAGE_LIBRARY);
/** Barcha rasmsiz mahsulotlarga kutubxonadan mos rasm biriktirish */
export const applyLibrary = async (): Promise<{ attached: number }> =>
  (await apiClient.post(`${ENDPOINTS.ADMIN.IMAGE_LIBRARY}apply/`)).data?.data ?? { attached: 0 };
export const productsApi = createResource<ProductListItem, ProductDetail>(ENDPOINTS.ADMIN.PRODUCTS);

export const getProductsMeta = async (): Promise<{ status_counts: Record<string, number> }> =>
  (await apiClient.get(`${ENDPOINTS.ADMIN.PRODUCTS}meta/`)).data;

export const categoryHooks = createResourceHooks('categories', categoriesApi);
export const libraryHooks = createResourceHooks('image-library', libraryApi);
export const productHooks = createResourceHooks('products', productsApi);

export const PRODUCT_STATUS: Record<string, { label: string; tone: 'warning' | 'success' | 'danger' }> = {
  PENDING: { label: 'Tekshiruvda', tone: 'warning' },
  ACTIVE: { label: 'Tasdiqlangan', tone: 'success' },
  DELETED: { label: "Rad etilgan / o'chirilgan", tone: 'danger' },
};

/** MilliyMarket kategoriyasi xususiyatlari shabloni (sotuvchi formasida shu maydonlar chiqadi) */
export type AttributeKind = 'TEXT' | 'NUMBER' | 'BOOL' | 'CHOICE';
export interface CategoryAttribute {
  uuid?: string;
  name: string;
  group: string;
  kind: AttributeKind;
  unit: string;
  choices: string[];
  required: boolean;
  filterable: boolean;
  /** Ota kategoriyadan meros (faqat o'qish) */
  inherited?: boolean;
}
export interface CategoryAttributes { own: CategoryAttribute[]; inherited: CategoryAttribute[] }

export const getCategoryAttributes = async (uuid: string): Promise<CategoryAttributes> =>
  (await apiClient.get(`${ENDPOINTS.ADMIN.CATEGORIES}${uuid}/attributes/`)).data;
export const saveCategoryAttributes = async (uuid: string, attributes: CategoryAttribute[]): Promise<CategoryAttributes> =>
  (await apiClient.put(`${ENDPOINTS.ADMIN.CATEGORIES}${uuid}/attributes/`, { attributes })).data;
