// Labels for known partner_type values — falls back to the raw value for
// any type the backend introduces that isn't listed here yet.
export const PARTNER_TYPE_LABELS: Record<string, string> = {
  RESTAURANT: 'Restoran',
  SHOP: "Do'kon",
  PHARMACY: 'Dorixona',
  MARKET: 'Bozor',
};

/** Do'kon yo'nalishi (faqat SHOP uchun) */
export const SHOP_KIND_LABELS: Record<string, string> = {
  GROCERY: "Oziq-ovqat do'koni",
  MARKET: 'MilliyMarket',
};

/** Hamkor turi + do'kon yo'nalishi bitta yozuvda: «Restoran», «Do'kon · MilliyMarket» */
export function partnerKindLabel(p: { partner_type: string; shop_kind?: string }): string {
  const base = PARTNER_TYPE_LABELS[p.partner_type] ?? p.partner_type;
  return p.partner_type === 'SHOP' && p.shop_kind ? `${base} · ${SHOP_KIND_LABELS[p.shop_kind] ?? p.shop_kind}` : base;
}

export const WEEKDAY_LABELS: { key: 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'; label: string }[] = [
  { key: 'mon', label: 'Dush' },
  { key: 'tue', label: 'Sesh' },
  { key: 'wed', label: 'Chor' },
  { key: 'thu', label: 'Pay' },
  { key: 'fri', label: 'Jum' },
  { key: 'sat', label: 'Shan' },
  { key: 'sun', label: 'Yak' },
];

export const FILIAL_STATUSES: Record<string, string> = { ACTIVE: 'Faol', INACTIVE: 'Faol emas', CLOSED: 'Yopiq' };

export const STAFF_ROLES: Record<string, string> = { manager: 'Menejer', cashier: 'Kassir', waiter: 'Ofitsiant' };
