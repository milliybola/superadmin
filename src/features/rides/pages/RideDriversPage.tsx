import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Ban, Check, FileText, Loader2, Plus, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { DataTable, type Column } from '@/shared/components/DataTable';
import { Field, SwitchField } from '@/shared/components/Field';
import { ChipTabs, FilterBar, SearchInput } from '@/shared/components/Filters';
import { FormDialog } from '@/shared/components/FormDialog';
import { PageHeader } from '@/shared/components/PageHeader';
import { Pill } from '@/shared/components/Pill';
import { useListParams } from '@/shared/hooks/useListParams';
import { formatDateTime, formatPhone, timeAgo } from '@/shared/lib/format';
import {
  DOC_TYPES, DRIVER_STATUSES, driverDocsApi, rideDriverHooks, rideTariffHooks, type DocType, type DriverDocument, type TaxiDriver,
} from '../api';

const statusOf = (s: string) => DRIVER_STATUSES.find((x) => x.value === s);
const errText = (e: unknown) => {
  const d = (e as { response?: { data?: Record<string, unknown> } }).response?.data;
  if (!d) return 'Xatolik yuz berdi';
  if (typeof d.detail === 'string') return d.detail;
  const first = Object.values(d)[0];
  return Array.isArray(first) ? String(first[0]) : String(first);
};

function services(d: TaxiDriver) {
  return [d.does_city_taxi && 'Shahar', d.does_intercity && 'Shaharlararo', d.does_parcel && 'Pochta'].filter(Boolean).join(' · ') || '—';
}

// ── Qo'shish / tahrirlash ─────────────────────────────────────────────────────

interface CarForm { courier_phone: string; car_model: string; car_color: string; car_year: string; plate: string; seats: string; has_ac: boolean; does_city_taxi: boolean; does_intercity: boolean; does_parcel: boolean; takes_economy: boolean; tariffs: number[]; is_female: boolean }

function DriverForm({ driver, onClose }: { driver?: TaxiDriver; onClose: () => void }) {
  const { create, update } = rideDriverHooks.useMutations();
  const [f, setF] = useState<CarForm>(() => ({
    courier_phone: '', car_model: driver?.car_model ?? '', car_color: driver?.car_color ?? '', car_year: driver?.car_year ? String(driver.car_year) : '',
    plate: driver?.plate ?? '', seats: String(driver?.seats ?? 4), has_ac: driver?.has_ac ?? false,
    does_city_taxi: driver?.does_city_taxi ?? true, does_intercity: driver?.does_intercity ?? false, does_parcel: driver?.does_parcel ?? true,
    takes_economy: driver?.takes_economy ?? true, tariffs: driver?.tariffs ?? [], is_female: driver?.is_female ?? false,
  }));
  const tariffList = rideTariffHooks.useList({}).data?.results ?? [];
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof CarForm>(k: K, v: CarForm[K]) => setF((x) => ({ ...x, [k]: v }));
  const busy = create.isPending || update.isPending;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    const body: Record<string, unknown> = { ...f, car_year: f.car_year ? Number(f.car_year) : null, seats: Number(f.seats) || 4 };
    if (driver) delete body.courier_phone;
    try {
      if (driver) await update.mutateAsync({ id: driver.uuid, body });
      else await create.mutateAsync(body);
      onClose();
    } catch (err) {
      const d = (err as { response?: { data?: Record<string, string[]> } }).response?.data;
      if (d) setErrors(Object.fromEntries(Object.entries(d).map(([k, v]) => [k, Array.isArray(v) ? v[0] : String(v)])));
    }
  };

  return (
    <FormDialog open onOpenChange={(o) => !o && onClose()} title={driver ? 'Mashina va xizmatlar' : "Haydovchi qo'shish"}
      description={driver ? undefined : "Haydovchi MilliyPro'da kuryer sifatida ro'yxatdan o'tgan bo'lishi kerak. Keyin hujjatlarini yuklang va tasdiqlang."}
      onSubmit={submit} submitting={busy} submitLabel={driver ? 'Saqlash' : "Qo'shish"}>
      {!driver && (
        <Field label="Kuryer telefoni" required error={errors.courier_phone} hint="+998 90 123 45 67">
          <Input value={f.courier_phone} onChange={(e) => set('courier_phone', e.target.value)} inputMode="tel" autoFocus />
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Mashina" required error={errors.car_model}><Input value={f.car_model} onChange={(e) => set('car_model', e.target.value)} placeholder="Chevrolet Cobalt" /></Field>
        <Field label="Rangi" required error={errors.car_color}><Input value={f.car_color} onChange={(e) => set('car_color', e.target.value)} placeholder="Oq" /></Field>
        <Field label="Davlat raqami" required error={errors.plate}><Input value={f.plate} onChange={(e) => set('plate', e.target.value)} placeholder="25 A 123 BC" /></Field>
        <Field label="Yili" error={errors.car_year}><Input value={f.car_year} onChange={(e) => set('car_year', e.target.value)} inputMode="numeric" /></Field>
        <Field label="Yo'lovchi o'rinlari" error={errors.seats}><Input value={f.seats} onChange={(e) => set('seats', e.target.value)} inputMode="numeric" /></Field>
      </div>
      <SwitchField label="Konditsioner bor" checked={f.has_ac} onChange={(v) => set('has_ac', v)} />
      <div className="grid gap-2">
        <SwitchField label="Shahar taksisi" checked={f.does_city_taxi} onChange={(v) => set('does_city_taxi', v)} />
        <SwitchField label="Shaharlararo" checked={f.does_intercity} onChange={(v) => set('does_intercity', v)} />
        <SwitchField label="Pochta" checked={f.does_parcel} onChange={(v) => set('does_parcel', v)} />
      </div>
      {f.does_city_taxi && (
        <div className="grid gap-2 rounded-lg border p-3">
          <div className="text-sm font-medium">Shahar taksisi tariflari</div>
          <SwitchField label="Oddiy" description="Oddiy tarif buyurtmalarini oladi" checked={f.takes_economy} onChange={(v) => set('takes_economy', v)} />
          {tariffList.map((t) => (
            <SwitchField key={t.id} label={t.name} description={t.description || undefined} checked={f.tariffs.includes(t.id)}
              onChange={(v) => set('tariffs', v ? [...f.tariffs, t.id] : f.tariffs.filter((x) => x !== t.id))} />
          ))}
          <SwitchField label="Ayol haydovchi" description="«Ayol haydovchi» tanlovli buyurtmalar faqat shularga boradi" checked={f.is_female} onChange={(v) => set('is_female', v)} />
          {errors.tariffs && <p className="text-sm text-destructive">{errors.tariffs}</p>}
        </div>
      )}
    </FormDialog>
  );
}

// ── Hujjatlar ─────────────────────────────────────────────────────────────────

function DocPreview({ driver, doc, full }: { driver: string; doc: DriverDocument; full?: boolean }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['ride-drivers', 'doc', driver, doc.id, doc.created_at],
    queryFn: () => driverDocsApi.blob(driver, doc.id),
    staleTime: Infinity,
    gcTime: 5 * 60_000,
  });
  if (isLoading) return <div className="flex h-full min-h-28 items-center justify-center"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>;
  if (error || !data) return <div className="flex h-full min-h-28 items-center justify-center text-sm text-destructive">Fayl ochilmadi</div>;
  if (data.type === 'application/pdf') {
    return full ? <iframe title={doc.doc_type_label} src={data.url} className="h-[70vh] w-full rounded-lg border" />
      : <div className="flex h-full min-h-28 flex-col items-center justify-center gap-1 text-muted-foreground"><FileText className="size-8" />PDF</div>;
  }
  return <img src={data.url} alt={doc.doc_type_label} className={full ? 'max-h-[70vh] w-full rounded-lg object-contain' : 'h-full w-full object-cover'} />;
}

function Documents({ driver, onChanged }: { driver: TaxiDriver; onChanged: (d: TaxiDriver) => void }) {
  const [viewing, setViewing] = useState<DriverDocument | null>(null);
  const [rejecting, setRejecting] = useState<DriverDocument | null>(null);
  const [uploading, setUploading] = useState<DocType | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const target = useRef<DocType | null>(null);

  const pick = (t: DocType) => { target.current = t; fileRef.current?.click(); };
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !target.current) return;
    setUploading(target.current);
    try {
      onChanged(await driverDocsApi.upload(driver.uuid, target.current, file));
      toast.success('Yuklandi');
    } catch (err) {
      toast.error(errText(err));
    } finally {
      setUploading(null);
    }
  };
  const review = async (doc: DriverDocument, status: 'approved' | 'rejected', note = '') => {
    try {
      onChanged(await driverDocsApi.review(driver.uuid, doc.id, { status, note }));
    } catch (err) {
      toast.error(errText(err));
      throw err;
    }
  };

  return (
    <div className="space-y-3">
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" onChange={onFile} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {DOC_TYPES.map((t) => {
          const doc = driver.documents.find((d) => d.doc_type === t.value);
          return (
            <Card key={t.value} className="overflow-hidden p-0">
              <button type="button" className="block h-32 w-full bg-muted" onClick={() => doc && setViewing(doc)} disabled={!doc}>
                {doc ? <DocPreview driver={driver.uuid} doc={doc} /> : <span className="text-xs text-muted-foreground">Yuklanmagan</span>}
              </button>
              <div className="space-y-2 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">{t.label}{t.required && <span className="text-destructive"> *</span>}</span>
                  {doc && <Pill tone={doc.status === 'approved' ? 'success' : doc.status === 'rejected' ? 'danger' : 'warning'}>
                    {doc.status === 'approved' ? 'Tasdiqlangan' : doc.status === 'rejected' ? 'Rad etilgan' : 'Kutilmoqda'}</Pill>}
                </div>
                {doc?.status === 'rejected' && doc.note && <p className="text-xs text-destructive">{doc.note}</p>}
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => pick(t.value)} disabled={uploading !== null}>
                    {uploading === t.value ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : <Upload className="mr-1 size-3.5" />}
                    {doc ? 'Almashtirish' : 'Yuklash'}
                  </Button>
                  {doc && doc.status !== 'approved' && <Button size="sm" variant="outline" onClick={() => review(doc, 'approved')}><Check className="mr-1 size-3.5" />To'g'ri</Button>}
                  {doc && doc.status !== 'rejected' && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setRejecting(doc)}><X className="mr-1 size-3.5" />Rad</Button>}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
      {viewing && (
        <Dialog open onOpenChange={(o) => !o && setViewing(null)}>
          <DialogContent className="sm:max-w-3xl">
            <DialogHeader><DialogTitle>{viewing.doc_type_label}</DialogTitle></DialogHeader>
            <DocPreview driver={driver.uuid} doc={viewing} full />
          </DialogContent>
        </Dialog>
      )}
      <ConfirmDialog open={!!rejecting} onOpenChange={(o) => !o && setRejecting(null)} title="Hujjatni rad etish" destructive confirmLabel="Rad etish"
        description="Haydovchi sababni ko'radi va qayta yuklaydi." reason={{ label: 'Sabab', required: true, placeholder: "Masalan: rasm xira, raqam ko'rinmaydi" }}
        onConfirm={(note) => rejecting && review(rejecting, 'rejected', note)} />
    </div>
  );
}

// ── Haydovchi oynasi ──────────────────────────────────────────────────────────

function DriverDialog({ uuid, onClose }: { uuid: string; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: driver, isLoading } = rideDriverHooks.useDetail(uuid);
  const { act } = rideDriverHooks.useMutations();
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<'reject' | 'block' | null>(null);

  const setDriver = (d: TaxiDriver) => {
    qc.setQueryData(['ride-drivers', 'detail', uuid], d);
    qc.invalidateQueries({ queryKey: ['ride-drivers', 'list'] });
  };
  const run = async (name: string, body?: unknown, message?: string) => {
    const d = await act.mutateAsync({ id: uuid, name, body, message });
    setDriver(d as TaxiDriver);
  };

  const st = driver && statusOf(driver.status);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
        {isLoading || !driver ? <div className="flex h-60 items-center justify-center"><Loader2 className="size-6 animate-spin" /></div> : (
          <div className="space-y-5">
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2">
                {driver.full_name || 'Haydovchi'} {st && <Pill tone={st.tone}>{st.label}</Pill>}
                {driver.is_online && <Pill tone="success" dot>Liniyada</Pill>}
              </DialogTitle>
            </DialogHeader>
            <div className="grid gap-3 text-sm sm:grid-cols-3">
              <div><div className="text-muted-foreground">Telefon</div>{formatPhone(driver.phone)}</div>
              <div><div className="text-muted-foreground">Mashina</div>{driver.car_color} {driver.car_model}{driver.car_year ? `, ${driver.car_year}` : ''}</div>
              <div><div className="text-muted-foreground">Raqam</div><b>{driver.plate}</b></div>
              <div><div className="text-muted-foreground">Xizmatlar</div>{services(driver)}</div>
              <div><div className="text-muted-foreground">O'rinlar</div>{driver.seats}{driver.has_ac ? ' · konditsioner' : ''}</div>
              <div><div className="text-muted-foreground">Safarlar</div>{driver.trips_count} · ⭐ {Number(driver.rating).toFixed(1)}</div>
            </div>
            {driver.review_note && (
              <div className="rounded-lg border p-3 text-sm"><b>Izoh:</b> {driver.review_note} <span className="text-muted-foreground">— {driver.reviewed_by_name}, {formatDateTime(driver.reviewed_at)}</span></div>
            )}
            {driver.missing_documents.length > 0 && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                Tasdiqlash uchun yetishmaydi: {driver.missing_documents.map((m) => DOC_TYPES.find((t) => t.value === m)?.label).join(', ')}
              </div>
            )}
            <Documents driver={driver} onChanged={setDriver} />
            <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
              <Button variant="outline" onClick={() => setEditing(true)}>Mashinani tahrirlash</Button>
              {driver.status !== 'BLOCKED' && <Button variant="outline" className="text-destructive" onClick={() => setConfirm('block')}><Ban className="mr-2 size-4" />Bloklash</Button>}
              {driver.status !== 'REJECTED' && driver.status !== 'APPROVED' && <Button variant="outline" onClick={() => setConfirm('reject')}>Rad etish</Button>}
              {driver.status !== 'APPROVED' && (
                <Button onClick={() => run('approve', undefined, 'Haydovchi tasdiqlandi').catch(() => undefined)} disabled={act.isPending || driver.missing_documents.length > 0}>
                  <Check className="mr-2 size-4" />Tasdiqlash
                </Button>
              )}
            </div>
          </div>
        )}
        {editing && driver && <DriverForm driver={driver} onClose={() => setEditing(false)} />}
        <ConfirmDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)} destructive
          title={confirm === 'block' ? 'Haydovchini bloklash' : 'Arizani rad etish'}
          description={confirm === 'block' ? "Haydovchi liniyadan chiqariladi va buyurtma ololmaydi." : 'Haydovchi sababni ko\'radi.'}
          confirmLabel={confirm === 'block' ? 'Bloklash' : 'Rad etish'} reason={{ label: 'Sabab', required: true }}
          onConfirm={(note) => run(confirm === 'block' ? 'block' : 'reject', { note })} />
      </DialogContent>
    </Dialog>
  );
}

// ── Sahifa ────────────────────────────────────────────────────────────────────

export default function RideDriversPage() {
  const { params, update } = useListParams();
  const status = params.filters.status ?? '';
  const search = params.filters.search ?? '';
  const q = rideDriverHooks.useList({ page: params.page, page_size: params.pageSize, status: status || undefined, search: search || undefined });
  const [adding, setAdding] = useState(false);
  const open = params.filters.driver;

  const columns: Column<TaxiDriver>[] = [
    { key: 'name', header: 'Haydovchi', cell: (d) => <div><div className="font-medium">{d.full_name || '—'}</div><div className="text-xs text-muted-foreground">{formatPhone(d.phone)}</div></div> },
    { key: 'car', header: 'Mashina', cell: (d) => <div><div>{d.car_color} {d.car_model}</div><div className="text-xs font-medium">{d.plate}</div></div> },
    { key: 'services', header: 'Xizmatlar', cell: services, hideBelow: 'md' },
    { key: 'docs', header: 'Hujjatlar', hideBelow: 'lg', cell: (d) => d.missing_documents.length ? <Pill tone="warning">{d.missing_documents.length} ta yetishmaydi</Pill> : <Pill tone="success">To'liq</Pill> },
    { key: 'status', header: 'Holat', cell: (d) => { const s = statusOf(d.status); return <div className="flex flex-wrap gap-1">{s && <Pill tone={s.tone}>{s.label}</Pill>}{d.is_online && <Pill tone="success" dot>Liniyada</Pill>}</div>; } },
    { key: 'created', header: 'Ariza', hideBelow: 'xl', cell: (d) => <span className="text-sm text-muted-foreground">{timeAgo(d.created_at)}</span> },
  ];

  return (
    <div>
      <PageHeader title="Taksi haydovchilari" description="Hujjatlarni tekshiring va tasdiqlang. Tasdiqlangan haydovchi MilliyPro'da taksi rejimini yoqa oladi."
        back={{ to: '/rides', label: 'Taksi va pochta' }}
        actions={<Button onClick={() => setAdding(true)}><Plus className="mr-2 size-4" />Haydovchi qo'shish</Button>} />
      <FilterBar active={!!(status || search)} onReset={() => update({ status: null, search: null })}>
        <ChipTabs value={status} onChange={(v) => update({ status: v })} items={[{ value: '', label: 'Hammasi' }, ...DRIVER_STATUSES.map((s) => ({ value: s.value, label: s.label }))]} />
        <SearchInput value={search} onChange={(v) => update({ search: v })} placeholder="Ism, telefon yoki raqam" className="w-64" />
      </FilterBar>
      <DataTable columns={columns} rows={q.data?.results} rowKey={(d) => d.uuid} loading={q.isLoading} error={q.error} onRetry={() => q.refetch()}
        onRowClick={(d) => update({ driver: d.uuid }, false)} page={params.page} pageSize={params.pageSize} total={q.data?.count ?? 0}
        onPageChange={(p) => update({ page: p }, false)} emptyTitle="Haydovchi yo'q"
        emptyDescription="Haydovchilar MilliyPro'dan ariza yuborganda shu yerda paydo bo'ladi (2-bosqich). Hozircha qo'lda qo'shishingiz mumkin." />
      {adding && <DriverForm onClose={() => setAdding(false)} />}
      {open && <DriverDialog uuid={open} onClose={() => update({ driver: null }, false)} />}
    </div>
  );
}
