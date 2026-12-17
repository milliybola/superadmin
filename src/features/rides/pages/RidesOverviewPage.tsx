import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Car, Clock, MapPinned, Route, UserCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Field, SwitchField } from '@/shared/components/Field';
import { PageHeader } from '@/shared/components/PageHeader';
import { StatCard } from '@/shared/components/StatCard';
import { ErrorState } from '@/shared/components/State';
import { formatMoney, formatNumber } from '@/shared/lib/format';
import { previewCityFare, useRideSettings, useRideStats, useSaveRideSettings, type RideSettings } from '../api';

type NumKey = { [K in keyof RideSettings]: RideSettings[K] extends number | string ? K : never }[keyof RideSettings];

const TARIFF_FIELDS: { key: NumKey; label: string; hint?: string }[] = [
  { key: 'city_base_fare', label: "Boshlang'ich narx (so'm)" },
  { key: 'city_base_km', label: "Boshlang'ich narxga kiradigan km" },
  { key: 'city_per_km', label: "Har km narxi (so'm)" },
  { key: 'city_min_fare', label: "Eng kam narx (so'm)" },
  { key: 'round_to', label: "Yaxlitlash (so'm)", hint: 'Narx shu songa yuqoriga yaxlitlanadi' },
  { key: 'city_max_km', label: 'Shahar safari eng uzoq (km)', hint: 'Uzoqroq — «Shaharlararo»' },
];

const PARCEL_FIELDS: { key: NumKey; label: string }[] = [
  { key: 'parcel_factor_small', label: 'Hujjat / kichik' },
  { key: 'parcel_factor_medium', label: "O'rtacha quti" },
  { key: 'parcel_factor_large', label: 'Katta' },
  { key: 'parcel_factor_trunk', label: 'Butun yukxona' },
];

const QUEUE_FIELDS: { key: NumKey; label: string; hint?: string }[] = [
  { key: 'offer_batch_size', label: 'Bir vaqtda nechta haydovchiga' },
  { key: 'offer_timeout_sec', label: 'Taklif muddati (soniya)' },
  { key: 'search_timeout_sec', label: 'Jami qidiruv (soniya)', hint: "Shundan keyin mijozga «haydovchi topilmadi»" },
  { key: 'offer_radius_km', label: 'Qidirish radiusi (km)' },
  { key: 'road_factor', label: "Yo'l koeffitsienti", hint: "To'g'ri chiziq masofasi × shu son" },
  { key: 'avg_speed_kmh', label: "O'rtacha tezlik (km/soat)" },
  { key: 'sos_phone', label: 'Favqulodda raqam' },
  { key: 'driver_cancel_limit_30d', label: 'Haydovchi 30 kunda bekor qilish chegarasi' },
];

const PREVIEW_KM = [1, 3, 5, 10];

function SettingsForm({ settings }: { settings: RideSettings }) {
  const save = useSaveRideSettings();
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries([...TARIFF_FIELDS, ...PARCEL_FIELDS, ...QUEUE_FIELDS].map((f) => [f.key, String(settings[f.key])])),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  const merged = { ...settings, ...Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, k === 'sos_phone' ? v : Number(v) || 0])) } as RideSettings;
  const dirty = Object.entries(draft).some(([k, v]) => v !== String(settings[k as NumKey]));

  const submit = async () => {
    setErrors({});
    const body: Record<string, string | number> = {};
    for (const [k, v] of Object.entries(draft)) if (v !== String(settings[k as NumKey])) body[k] = v;
    try {
      await save.mutateAsync(body as Partial<RideSettings>);
    } catch (e) {
      const data = (e as { response?: { data?: Record<string, string[] | string> } }).response?.data;
      if (data) setErrors(Object.fromEntries(Object.entries(data).map(([k, v]) => [k, Array.isArray(v) ? v[0] : String(v)])));
    }
  };

  const input = (f: { key: NumKey; label: string; hint?: string }) => (
    <Field key={f.key} label={f.label} hint={f.hint} error={errors[f.key]}>
      <Input value={draft[f.key]} inputMode={f.key === 'sos_phone' ? 'tel' : 'decimal'}
        onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))} />
    </Field>
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Shahar taksisi tarifi</CardTitle>
          <CardDescription>Boshlang'ich narx + har km. Mijoz narxni oldindan ko'radi, yo'lda o'zgarmaydi.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{TARIFF_FIELDS.map(input)}</div>
          <div className="rounded-lg bg-muted/50 p-3">
            <div className="mb-2 text-xs font-medium text-muted-foreground">Oldindan ko'rish (shahar ichida)</div>
            <div className="flex flex-wrap gap-2">
              {PREVIEW_KM.map((km) => (
                <div key={km} className="rounded-md border bg-background px-3 py-1.5 text-sm">
                  {km} km — <b>{formatMoney(previewCityFare(merged, km))}</b>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Pochta</CardTitle>
          <CardDescription>Shahar ichida: taksi narxi × o'lcham ulushi. Shaharlararo pochta narxini haydovchi qo'yadi.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PARCEL_FIELDS.map((f) => (
              <div key={f.key} className="space-y-1">
                {input(f)}
                <p className="text-xs text-muted-foreground">3 km: {formatMoney(Math.ceil(previewCityFare(merged, 3) * (Number(draft[f.key]) || 0) / Math.max(1, merged.round_to)) * Math.max(1, merged.round_to))}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Haydovchi qidirish va xavfsizlik</CardTitle>
          <CardDescription>Shahar buyurtmasi eng yaqin haydovchilarga birdaniga yuboriladi, birinchi qabul qilgan oladi.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{QUEUE_FIELDS.map(input)}</div>
        </CardContent>
      </Card>

      <div className="sticky bottom-4 flex justify-end">
        <Button size="lg" onClick={submit} disabled={!dirty || save.isPending} className="shadow-lg">
          {save.isPending ? 'Saqlanmoqda…' : "O'zgarishlarni saqlash"}
        </Button>
      </div>
    </div>
  );
}

function Sections({ settings }: { settings: RideSettings }) {
  const save = useSaveRideSettings();
  const toggle = (key: 'taxi_enabled' | 'intercity_enabled' | 'parcel_enabled') => (v: boolean) => save.mutate({ [key]: v });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Bo'limlar</CardTitle>
        <CardDescription>Yopiq bo'lim mijozlarga ko'rinmaydi. Administrator hisobida doim ko'rinadi — sinab ko'rish uchun.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 md:grid-cols-3">
        <SwitchField label="Shahar taksisi" description="SuperApp → Taksi" checked={settings.taxi_enabled} onChange={toggle('taxi_enabled')} disabled={save.isPending} />
        <SwitchField label="Shaharlararo" description="Qatnovlar va so'rovlar" checked={settings.intercity_enabled} onChange={toggle('intercity_enabled')} disabled={save.isPending} />
        <SwitchField label="Pochta" description="Shahar ichi va shaharlararo" checked={settings.parcel_enabled} onChange={toggle('parcel_enabled')} disabled={save.isPending} />
      </CardContent>
    </Card>
  );
}

export default function RidesOverviewPage() {
  const settings = useRideSettings();
  const stats = useRideStats();
  const s = stats.data;

  return (
    <div>
      <PageHeader
        title="Taksi va pochta"
        description="Shahar taksisi, shaharlararo qatnovlar va pochta. To'lov faqat naqd, platforma komissiya olmaydi."
        actions={<>
          <Button variant="outline" asChild><Link to="/rides/drivers"><UserCheck className="mr-2 size-4" />Haydovchilar</Link></Button>
          <Button variant="outline" asChild><Link to="/rides/orders"><Car className="mr-2 size-4" />Buyurtmalar</Link></Button>
          <Button variant="outline" asChild><Link to="/rides/routes"><Route className="mr-2 size-4" />Yo'nalishlar</Link></Button>
        </>}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={UserCheck} label="Ariza kutmoqda" value={formatNumber(s?.drivers.pending)} loading={stats.isLoading} tone="warning"
          hint={<Link to="/rides/drivers?status=PENDING" className="underline">Ko'rib chiqish</Link>} />
        <StatCard icon={Activity} label="Liniyada" value={formatNumber(s?.drivers.online)} loading={stats.isLoading} tone="success"
          hint={`Tasdiqlangan: ${formatNumber(s?.drivers.approved)}`} />
        <StatCard icon={Clock} label="Faol buyurtmalar" value={formatNumber(s?.active_orders)} loading={stats.isLoading} tone="info"
          hint={`Bugun: ${formatNumber(s?.today.orders)} · yakunlangan ${formatNumber(s?.today.completed)}`} />
        <StatCard icon={MapPinned} label="Kelgusi qatnovlar" value={formatNumber(s?.upcoming_trips)} loading={stats.isLoading} tone="primary"
          hint="Shaharlararo, joy band qilish ochiq" />
      </div>

      {settings.isLoading ? (
        <div className="space-y-4"><Skeleton className="h-32" /><Skeleton className="h-72" /></div>
      ) : settings.error || !settings.data ? (
        <ErrorState onRetry={() => settings.refetch()} />
      ) : (
        <div className="space-y-6">
          <Sections settings={settings.data} />
          <SettingsForm key={settings.data.updated_at} settings={settings.data} />
        </div>
      )}
    </div>
  );
}
