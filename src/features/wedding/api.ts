import apiClient from '@/core/api/client';
import { ENDPOINTS } from '@/core/config/constants';
import { createResource } from '@/shared/api/resource';
import { createResourceHooks } from '@/shared/hooks/useResource';
import { useQuery } from '@tanstack/react-query';

export type CarColor = 'WHITE' | 'BLACK' | 'SILVER' | 'GRAY' | 'PEARL' | 'RED' | 'BLUE' | 'OTHER';
export type CarRole = 'LEAD' | 'CORTEGE' | 'BOTH';

export const COLOR_OPTIONS: { value: CarColor; label: string }[] = [
  { value: 'WHITE', label: 'Oq' }, { value: 'BLACK', label: 'Qora' }, { value: 'SILVER', label: 'Kumush' },
  { value: 'GRAY', label: 'Kulrang' }, { value: 'PEARL', label: 'Sadaf' }, { value: 'RED', label: 'Qizil' },
  { value: 'BLUE', label: "Ko'k" }, { value: 'OTHER', label: 'Boshqa' },
];
export const ROLE_OPTIONS: { value: CarRole; label: string }[] = [
  { value: 'LEAD', label: 'Bosh mashina' }, { value: 'CORTEGE', label: 'Kortej' },
  { value: 'BOTH', label: 'Bosh mashina va kortej' },
];

export interface WeddingCarImage { id: number; url: string; position: number }

export interface WeddingCar {
  uuid: string;
  model_name: string;
  color: CarColor;
  color_label: string;
  year: number | null;
  role: CarRole;
  role_label: string;
  decorated: boolean;
  owner_name: string;
  owner_phone: string;
  telegram_username: string;
  city: string;
  travels_outside: boolean;
  description: string;
  price_wedding_day: number | null;
  price_zags_only: number | null;
  price_outside: number | null;
  consent_by: string;
  consent_at: string;
  is_active: boolean;
  sort_order: number;
  views_count: number;
  calls_count: number;
  images: WeddingCarImage[];
  created_at: string;
}

export interface WeddingStats {
  active: number;
  total: number;
  min_required: number;
  enabled: boolean;
  views_30d: number;
  calls_30d: number;
  telegram_30d: number;
  unique_callers_30d: number;
}

const BASE = ENDPOINTS.ADMIN.WEDDING_CARS;
export const weddingCarsApi = createResource<WeddingCar>(BASE);
export const weddingCarHooks = createResourceHooks('wedding-cars', weddingCarsApi);

export const weddingImagesApi = {
  add: async (uuid: string, files: File[]): Promise<WeddingCar> => {
    const fd = new FormData();
    files.forEach((f) => fd.append('images', f));
    return (await apiClient.post(`${BASE}${uuid}/images/`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })).data;
  },
  remove: async (uuid: string, id: number): Promise<WeddingCar> => (await apiClient.delete(`${BASE}${uuid}/images/${id}/`)).data,
  makeMain: async (uuid: string, id: number): Promise<WeddingCar> => (await apiClient.post(`${BASE}${uuid}/images/${id}/main/`)).data,
};

export const useWeddingStats = () =>
  useQuery({ queryKey: ['wedding-cars', 'stats'], queryFn: async (): Promise<WeddingStats> => (await apiClient.get(`${BASE}stats/`)).data });
