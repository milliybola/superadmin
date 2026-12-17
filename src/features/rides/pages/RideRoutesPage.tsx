import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { Field, SwitchField } from '@/shared/components/Field';
import { FormDialog } from '@/shared/components/FormDialog';
import { PageHeader } from '@/shared/components/PageHeader';
import { Pill } from '@/shared/components/Pill';
import { ErrorState } from '@/shared/components/State';
import { formatMoney } from '@/shared/lib/format';
import { rideCityHooks, rideRouteHooks, type RideCity, type RideRoute } from '../api';

const SELECT_CLS = 'h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm';

function serverErrors(e: unknown): Record<string, string> {
  const d = (e as { response?: { data?: Record<string, string[] | string> } }).response?.data;
  return d ? Object.fromEntries(Object.entries(d).map(([k, v]) => [k, Array.isArray(v) ? v[0] : String(v)])) : {};
}

// ── Shahar ────────────────────────────────────────────────────────────────────

function CityForm({ city, onClose }: { city?: RideCity; onClose: () => void }) {
  const { create, update } = rideCityHooks.useMutations();
  const [f, setF] = useState({
    name: city?.name ?? '', region: city?.region ?? '', coords: city ? `${city.lat}, ${city.lng}` : '',
    is_home: city?.is_home ?? false, is_active: city?.is_active ?? true, sort_order: String(city?.sort_order ?? 0),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const m = f.coords.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (!m) { setErrors({ coords: 'Xaritadan nusxa oling: "40.123456, 67.123456"' }); return; }
    const body = { name: f.name, region: f.region, lat: Number(m[1]).toFixed(6), lng: Number(m[2]).toFixed(6), is_home: f.is_home, is_active: f.is_active, sort_order: Number(f.sort_order) || 0 };
    try {
      if (city) await update.mutateAsync({ id: city.id, body });
      else await create.mutateAsync(body);
      onClose();
    } catch (err) {
      const s = serverErrors(err);
      setErrors({ ...s, coords: s.lat || s.lng || '' });
    }
  };

  return (
    <FormDialog open onOpenChange={(o) => !o && onClose()} title={city ? 'Shaharni tahrirlash' : "Shahar qo'shish"} onSubmit={submit} submitting={create.isPending || update.isPending}>
      <Field label="Nomi" required error={errors.name}><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="Viloyat" error={errors.region}><Input value={f.region} onChange={(e) => setF({ ...f, region: e.target.value })} /></Field>
      <Field label="Markaz koordinatasi" required error={errors.coords} hint="Yandex/Google xaritadan: kenglik, uzunlik"><Input value={f.coords} onChange={(e) => setF({ ...f, coords: e.target.value })} placeholder="40.115800, 67.842200" /></Field>
      <Field label="Tartib" error={errors.sort_order}><Input value={f.sort_order} onChange={(e) => setF({ ...f, sort_order: e.target.value })} inputMode="numeric" /></Field>
      <SwitchField label="Uy shahri" description="Shahar taksisi va pochtasi shu shaharda ishlaydi" checked={f.is_home} onChange={(v) => setF({ ...f, is_home: v })} />
      <SwitchField label="Faol" checked={f.is_active} onChange={(v) => setF({ ...f, is_active: v })} />
    </FormDialog>
  );
}

// ── Yo'nalish ─────────────────────────────────────────────────────────────────

const NUM_FIELDS: { key: keyof RideRoute; label: string }[] = [
  { key: 'distance_km', label: 'Masofa (km)' },
  { key: 'duration_min', label: "Yo'l vaqti (daqiqa)" },
  { key: 'seat_price_min', label: "O'rin: eng kam (so'm)" },
  { key: 'seat_price_max', label: "O'rin: eng ko'p (so'm)" },
  { key: 'seat_price_recommended', label: "O'rin: tavsiya (so'm)" },
  { key: 'parcel_price_recommended', label: "Pochta: tavsiya (so'm)" },
];

function RouteForm({ route, cities, onClose }: { route?: RideRoute; cities: RideCity[]; onClose: () => void }) {
  const { create, update } = rideRouteHooks.useMutations();
  const home = cities.find((c) => c.is_home);
  const [f, setF] = useState<Record<string, string>>(() => ({
    city_a: String(route?.city_a ?? home?.id ?? ''), city_b: String(route?.city_b ?? ''),
    ...Object.fromEntries(NUM_FIELDS.map((n) => [n.key, route ? String(route[n.key]) : ''])),
  }));
  const [active, setActive] = useState(route?.is_active ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = { ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, Number(v) || 0])), is_active: active };
    try {
      if (route) await update.mutateAsync({ id: route.id, body });
      else await create.mutateAsync(body);
      onClose();
    } catch (err) {
      setErrors(serverErrors(err));
    }
  };

  return (
    <FormDialog open onOpenChange={(o) => !o && onClose()} title={route ? "Yo'nalishni tahrirlash" : "Yo'nalish qo'shish"} wide
      description="Yo'nalish ikki tomonlama ishlaydi. Haydovchi o'rin narxini eng kam va eng ko'p oralig'ida qo'yadi."
      onSubmit={submit} submitting={create.isPending || update.isPending}>
      <div className="grid gap-4 sm:grid-cols-2">
        {(['city_a', 'city_b'] as const).map((k, i) => (
          <Field key={k} label={i === 0 ? 'Shahar' : 'Shahar (ikkinchi)'} required error={errors[k]}>
            <select className={SELECT_CLS} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })}>
              <option value="">Tanlang</option>
              {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
        ))}
        {NUM_FIELDS.map((n) => (
          <Field key={n.key} label={n.label} required error={errors[n.key]}>
            <Input value={f[n.key]} onChange={(e) => setF({ ...f, [n.key]: e.target.value })} inputMode="numeric" />
          </Field>
        ))}
      </div>
      <SwitchField label="Faol" checked={active} onChange={setActive} />
    </FormDialog>
  );
}

export default function RideRoutesPage() {
  const cities = rideCityHooks.useList({});
  const routes = rideRouteHooks.useList({});
  const cityMut = rideCityHooks.useMutations();
  const routeMut = rideRouteHooks.useMutations();
  const [cityForm, setCityForm] = useState<RideCity | 'new' | null>(null);
  const [routeForm, setRouteForm] = useState<RideRoute | 'new' | null>(null);
  const [delCity, setDelCity] = useState<RideCity | null>(null);
  const [delRoute, setDelRoute] = useState<RideRoute | null>(null);
  const cityList = cities.data?.results ?? [];

  return (
    <div>
      <PageHeader title="Shaharlar va yo'nalishlar" back={{ to: '/rides', label: 'Taksi va pochta' }}
        description="Shaharlararo qatnovlar shu yo'nalishlar bo'yicha e'lon qilinadi. Masofa va narxlar boshida taxminiy kiritilgan — to'g'rilab chiqing." />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
            <div><CardTitle>Yo'nalishlar</CardTitle><CardDescription>Bir o'rin narxi oralig'i va tavsiya</CardDescription></div>
            <Button size="sm" onClick={() => setRouteForm('new')} disabled={cityList.length < 2}><Plus className="mr-1 size-4" />Qo'shish</Button>
          </CardHeader>
          <CardContent>
            {routes.isLoading ? <Skeleton className="h-40" /> : routes.error ? <ErrorState onRetry={() => routes.refetch()} /> : (
              <div className="divide-y">
                {(routes.data?.results ?? []).map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-48 flex-1">
                      <div className="font-medium">{r.city_a_name} ↔ {r.city_b_name} {!r.is_active && <Pill>Nofaol</Pill>}</div>
                      <div className="text-xs text-muted-foreground">{r.distance_km} km · ~{Math.round(r.duration_min / 6) / 10} soat</div>
                    </div>
                    <div className="text-sm">
                      <div><b>{formatMoney(r.seat_price_recommended)}</b> <span className="text-muted-foreground">({formatMoney(r.seat_price_min)} – {formatMoney(r.seat_price_max)})</span></div>
                      <div className="text-xs text-muted-foreground">Pochta: {formatMoney(r.parcel_price_recommended)}</div>
                    </div>
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" onClick={() => setRouteForm(r)} aria-label="Tahrirlash"><Pencil className="size-4" /></Button>
                      <Button size="icon" variant="ghost" onClick={() => setDelRoute(r)} aria-label="O'chirish"><Trash2 className="size-4 text-destructive" /></Button>
                    </div>
                  </div>
                ))}
                {!routes.data?.results.length && <p className="py-6 text-center text-sm text-muted-foreground">Yo'nalish yo'q</p>}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
            <div><CardTitle>Shaharlar</CardTitle><CardDescription>Uy shahri — taksi va pochta ishlaydigan joy</CardDescription></div>
            <Button size="sm" variant="outline" onClick={() => setCityForm('new')}><Plus className="mr-1 size-4" />Qo'shish</Button>
          </CardHeader>
          <CardContent>
            {cities.isLoading ? <Skeleton className="h-40" /> : cities.error ? <ErrorState onRetry={() => cities.refetch()} /> : (
              <div className="divide-y">
                {cityList.map((c) => (
                  <div key={c.id} className="flex items-center gap-2 py-2.5">
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 font-medium">{c.name} {c.is_home && <Pill tone="primary">Uy shahri</Pill>} {!c.is_active && <Pill>Nofaol</Pill>}</div>
                      <div className="text-xs text-muted-foreground">{c.region}</div>
                    </div>
                    <Button size="icon" variant="ghost" onClick={() => setCityForm(c)} aria-label="Tahrirlash"><Pencil className="size-4" /></Button>
                    <Button size="icon" variant="ghost" onClick={() => setDelCity(c)} aria-label="O'chirish"><Trash2 className="size-4 text-destructive" /></Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {cityForm && <CityForm city={cityForm === 'new' ? undefined : cityForm} onClose={() => setCityForm(null)} />}
      {routeForm && <RouteForm route={routeForm === 'new' ? undefined : routeForm} cities={cityList} onClose={() => setRouteForm(null)} />}
      <ConfirmDialog open={!!delCity} onOpenChange={(o) => !o && setDelCity(null)} destructive title={`${delCity?.name} o'chirilsinmi?`}
        description="Qatnov yoki buyurtmalarda ishlatilgan bo'lsa o'chmaydi — nofaol qiling. Shu shahardagi yo'nalishlar ham o'chadi."
        confirmLabel="O'chirish" onConfirm={() => delCity && cityMut.remove.mutateAsync(delCity.id)} />
      <ConfirmDialog open={!!delRoute} onOpenChange={(o) => !o && setDelRoute(null)} destructive title="Yo'nalish o'chirilsinmi?"
        description="Mavjud qatnovlarga ta'sir qilmaydi. Vaqtincha to'xtatish uchun nofaol qilish yetarli." confirmLabel="O'chirish"
        onConfirm={() => delRoute && routeMut.remove.mutateAsync(delRoute.id)} />
    </div>
  );
}
