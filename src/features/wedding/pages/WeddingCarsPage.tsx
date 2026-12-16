import { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { Car, Eye, ImagePlus, MessageCircle, Phone, Plus, Star, Trash2, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { PageHeader } from '@/shared/components/PageHeader';
import { FilterBar, FilterSelect, SearchInput } from '@/shared/components/Filters';
import { FormDialog } from '@/shared/components/FormDialog';
import { Field, SwitchField } from '@/shared/components/Field';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { EmptyState, ErrorState } from '@/shared/components/State';
import { Pill } from '@/shared/components/Pill';
import { StatCard } from '@/shared/components/StatCard';
import { useListParams } from '@/shared/hooks/useListParams';
import { applyServerErrors } from '@/shared/lib/formErrors';
import { formatMoney, formatNumber, formatPhone } from '@/shared/lib/format';
import {
  COLOR_OPTIONS, ROLE_OPTIONS, useWeddingStats, weddingCarHooks, weddingImagesApi, type WeddingCar,
} from '../api';

const MAX_IMAGES = 6;
const MAX_MB = 5;
const SELECT_CLS = 'h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm';

const money = z.string().trim().regex(/^\d*$/, 'Faqat raqam (bo\'sh — «Kelishiladi»)');
const schema = z.object({
  model_name: z.string().trim().min(2, 'Modelni kiriting').max(80),
  color: z.string(),
  year: z.string().trim().regex(/^(\d{4})?$/, 'Yil 4 ta raqam'),
  role: z.string(),
  decorated: z.boolean(),
  owner_name: z.string().trim().min(2, 'Ismni kiriting').max(60),
  owner_phone: z.string().trim().min(9, 'Telefonni kiriting'),
  telegram_username: z.string().trim().max(40),
  city: z.string().trim().min(2).max(60),
  travels_outside: z.boolean(),
  description: z.string().trim().max(600),
  price_wedding_day: money,
  price_zags_only: money,
  price_outside: money,
  consent_by: z.string().trim().min(2, 'Kim rozilik olganini yozing').max(80),
  consent_at: z.string().min(1, 'Sanani tanlang'),
  is_active: z.boolean(),
});
type Values = z.infer<typeof schema>;

const today = () => new Date().toISOString().slice(0, 10);
const EMPTY: Values = {
  model_name: '', color: 'WHITE', year: '', role: 'LEAD', decorated: false, owner_name: '', owner_phone: '',
  telegram_username: '', city: "G'allaorol", travels_outside: false, description: '', price_wedding_day: '',
  price_zags_only: '', price_outside: '', consent_by: '', consent_at: today(), is_active: true,
};
const str = (n: number | null) => (n === null || n === undefined ? '' : String(n));
const toValues = (c: WeddingCar): Values => ({
  model_name: c.model_name, color: c.color, year: str(c.year), role: c.role, decorated: c.decorated,
  owner_name: c.owner_name, owner_phone: c.owner_phone, telegram_username: c.telegram_username, city: c.city,
  travels_outside: c.travels_outside, description: c.description, price_wedding_day: str(c.price_wedding_day),
  price_zags_only: str(c.price_zags_only), price_outside: str(c.price_outside), consent_by: c.consent_by,
  consent_at: c.consent_at, is_active: c.is_active,
});
const price = (n: number | null) => (n === null ? 'Kelishiladi' : formatMoney(n));

/** Yangi rasmlar (hali yuklanmagan) — ko'rinish bilan */
function NewImages({ files, onChange, limit }: { files: File[]; onChange: (f: File[]) => void; limit: number }) {
  const ref = useRef<HTMLInputElement>(null);
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach((x) => URL.revokeObjectURL(x)), [urls]);
  const pick = (list: FileList | null) => {
    if (!list) return;
    const ok = Array.from(list).filter((f) => {
      if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { toast.error(`${f.name}: faqat JPG, PNG yoki WEBP.`); return false; }
      if (f.size > MAX_MB * 1024 * 1024) { toast.error(`${f.name}: ${MAX_MB} MB dan katta.`); return false; }
      return true;
    });
    onChange([...files, ...ok].slice(0, limit));
    if (ref.current) ref.current.value = '';
  };
  return (
    <>
      {urls.map((u, i) => (
        <div key={u} className="relative size-20 overflow-hidden rounded-lg border">
          <img src={u} alt="" className="size-full object-cover" />
          <button type="button" className="absolute right-1 top-1 rounded bg-background/90 p-0.5" aria-label="Olib tashlash"
            onClick={() => onChange(files.filter((_, j) => j !== i))}><X className="size-3.5" /></button>
          <span className="absolute bottom-1 left-1 rounded bg-background/90 px-1 text-[10px]">yangi</span>
        </div>
      ))}
      {limit > files.length && (
        <button type="button" onClick={() => ref.current?.click()}
          className="flex size-20 flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-xs text-muted-foreground hover:text-foreground">
          <ImagePlus className="size-5" />Rasm
        </button>
      )}
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => pick(e.target.files)} />
    </>
  );
}

function CarDialog({ car: initial, onClose }: { car?: WeddingCar; onClose: () => void }) {
  const qc = useQueryClient();
  const { create, update } = weddingCarHooks.useMutations();
  const [car, setCar] = useState<WeddingCar | undefined>(initial);
  const [files, setFiles] = useState<File[]>([]);
  const [imageError, setImageError] = useState('');
  const [busy, setBusy] = useState(false);
  const { register, handleSubmit, control, setError, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema), defaultValues: initial ? toValues(initial) : EMPTY,
  });
  const existing = car?.images ?? [];

  const imageAction = async (fn: () => Promise<WeddingCar>) => {
    setBusy(true);
    try { setCar(await fn()); qc.invalidateQueries({ queryKey: ['wedding-cars'] }); } finally { setBusy(false); }
  };

  const submit = handleSubmit(async (v) => {
    if (existing.length + files.length === 0) return setImageError('Kamida bitta rasm yuklang.');
    const fd = new FormData();
    Object.entries(v).forEach(([k, val]) => fd.append(k, typeof val === 'boolean' ? String(val) : val));
    files.forEach((f) => fd.append('images', f));
    try {
      if (car) await update.mutateAsync({ id: car.uuid, body: fd });
      else await create.mutateAsync(fd);
      onClose();
    } catch (e) {
      applyServerErrors(e, setError, Object.keys(EMPTY));
      const msg = (e as { response?: { data?: { images?: string[] } } }).response?.data?.images?.[0];
      if (msg) setImageError(msg);
    }
  });

  return (
    <FormDialog open onOpenChange={onClose} onSubmit={submit} submitting={create.isPending || update.isPending}
      title={car ? 'Mashinani tahrirlash' : "Mashina qo'shish"} wide>
      <Field label={`Rasmlar (1–${MAX_IMAGES} ta, birinchisi asosiy)`} required error={imageError}
        hint={`JPG, PNG yoki WEBP, har biri ${MAX_MB} MB gacha. Mashinani yon tomondan, yorug' joyda suratga oling.`}>
        <div className="flex flex-wrap gap-2">
          {existing.map((im, i) => (
            <div key={im.id} className="group relative size-20 overflow-hidden rounded-lg border">
              <img src={im.url} alt="" className="size-full object-cover" />
              {i === 0 ? <span className="absolute bottom-1 left-1 rounded bg-primary px-1 text-[10px] font-semibold text-primary-foreground">asosiy</span> : (
                <button type="button" disabled={busy} title="Asosiy qilish" className="absolute bottom-1 left-1 rounded bg-background/90 p-0.5"
                  onClick={() => imageAction(() => weddingImagesApi.makeMain(car!.uuid, im.id))}><Star className="size-3.5" /></button>
              )}
              <button type="button" disabled={busy} title="O'chirish" className="absolute right-1 top-1 rounded bg-background/90 p-0.5 text-destructive"
                onClick={() => imageAction(() => weddingImagesApi.remove(car!.uuid, im.id))}><Trash2 className="size-3.5" /></button>
            </div>
          ))}
          <NewImages files={files} onChange={(f) => { setFiles(f); setImageError(''); }} limit={MAX_IMAGES - existing.length} />
        </div>
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Model" required error={errors.model_name?.message}><Input placeholder="Chevrolet Malibu 2" {...register('model_name')} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Rang">
            <select className={SELECT_CLS} {...register('color')}>{COLOR_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
          </Field>
          <Field label="Yil" error={errors.year?.message}><Input inputMode="numeric" placeholder="2022" {...register('year')} /></Field>
        </div>
        <Field label="Turi">
          <select className={SELECT_CLS} {...register('role')}>{ROLE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
        </Field>
        <Field label="Shahar" error={errors.city?.message}><Input {...register('city')} /></Field>
        <Field label="Egasining ismi (ilovada ko'rinadi)" required error={errors.owner_name?.message}><Input placeholder="Akmal aka" {...register('owner_name')} /></Field>
        <Field label="Egasining telefoni" required error={errors.owner_phone?.message} hint="Ilovada ochiq ko'rinmaydi, faqat «Qo'ng'iroq qilish» bosilganda ishlatiladi.">
          <Input placeholder="+998 90 123 45 67" {...register('owner_phone')} />
        </Field>
        <Field label="Telegram (ixtiyoriy)" error={errors.telegram_username?.message} hint="Username, @ belgisisiz ham bo'ladi">
          <Input placeholder="akmal_toy" {...register('telegram_username')} />
        </Field>
      </div>

      <Field label="Narxlar, so'm" hint="Bo'sh qoldirilsa ilovada «Kelishiladi» deb chiqadi.">
        <div className="grid gap-3 sm:grid-cols-3">
          <div><Input inputMode="numeric" placeholder="To'y kuni" {...register('price_wedding_day')} /><p className="mt-1 text-xs text-muted-foreground">To'y kuni (4–5 soat)</p>{errors.price_wedding_day && <p className="text-xs text-destructive">{errors.price_wedding_day.message}</p>}</div>
          <div><Input inputMode="numeric" placeholder="Faqat ZAGS" {...register('price_zags_only')} /><p className="mt-1 text-xs text-muted-foreground">Faqat ZAGS (1–2 soat)</p>{errors.price_zags_only && <p className="text-xs text-destructive">{errors.price_zags_only.message}</p>}</div>
          <div><Input inputMode="numeric" placeholder="Shahar tashqarisi" {...register('price_outside')} /><p className="mt-1 text-xs text-muted-foreground">Shahar tashqarisi</p>{errors.price_outside && <p className="text-xs text-destructive">{errors.price_outside.message}</p>}</div>
        </div>
      </Field>

      <Field label="Egasining so'zi" error={errors.description?.message} hint="Masalan: «Bezakni o'zim olib kelaman, kortejga yana 3 ta oq Gentra topib beraman.»">
        <Textarea rows={3} {...register('description')} />
      </Field>

      <div className="grid gap-3 sm:grid-cols-2">
        <Controller control={control} name="decorated" render={({ field }) => <SwitchField label="Bezak bilan" checked={field.value} onChange={field.onChange} />} />
        <Controller control={control} name="travels_outside" render={({ field }) => <SwitchField label="Shahar tashqarisiga boradi" checked={field.value} onChange={field.onChange} />} />
      </div>

      <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-3 dark:bg-amber-950/30">
        <p className="text-sm font-medium">Egasining roziligi</p>
        <p className="text-xs text-muted-foreground">Egasi rasm, ism va telefon raqami ilovada ko'rsatilishiga rozi bo'lishi shart. Kim va qachon rozilik olganini yozing.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Rozilikni kim oldi" required error={errors.consent_by?.message}><Input placeholder="Ism" {...register('consent_by')} /></Field>
          <Field label="Sana" required error={errors.consent_at?.message}><Input type="date" {...register('consent_at')} /></Field>
        </div>
      </div>

      <Controller control={control} name="is_active" render={({ field }) => (
        <SwitchField label="Faol" description="Nofaol mashina ilovada ko'rinmaydi" checked={field.value} onChange={field.onChange} />
      )} />
    </FormDialog>
  );
}

export default function WeddingCarsPage() {
  const { params, query, setFilter, reset, hasFilters } = useListParams({ pageSize: 48 });
  const { data, isLoading, error, refetch } = weddingCarHooks.useList(query);
  const stats = useWeddingStats();
  const { update, remove } = weddingCarHooks.useMutations();
  const [edit, setEdit] = useState<WeddingCar | 'new' | null>(null);
  const [del, setDel] = useState<WeddingCar | null>(null);
  const f = params.filters;
  const s = stats.data;
  const missing = s ? Math.max(0, s.min_required - s.active) : 0;

  return (
    <>
      <PageHeader title="To'y mashinalari" description="ZAGS va to'y kortejiga chiqadigan mashinalar. Mijoz egasiga o'zi qo'ng'iroq qiladi, MilliyGo pulga aralashmaydi."
        actions={<Button onClick={() => setEdit('new')}><Plus className="mr-2 size-4" />Mashina qo'shish</Button>} />

      {s && (
        <div className={`mb-4 rounded-lg border p-3 text-sm ${s.enabled ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30' : 'border-amber-300 bg-amber-50 dark:bg-amber-950/30'}`}>
          {s.enabled
            ? <>Bo'lim mijozlarga <b>ko'rinmoqda</b> ({s.active} ta faol mashina).</>
            : <>Bo'lim hozircha <b>yashirin</b>: kamida {s.min_required} ta faol mashina kerak, yana <b>{missing} ta</b> qo'shing. Siz (admin) ilovada uni ko'ra olasiz.</>}
        </div>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Car} label="Faol mashinalar" value={s ? `${s.active} / ${s.total}` : '—'} loading={stats.isLoading} />
        <StatCard icon={Eye} label="Ko'rildi (30 kun)" value={formatNumber(s?.views_30d ?? 0)} loading={stats.isLoading} tone="info" />
        <StatCard icon={Phone} label="Qo'ng'iroq bosildi (30 kun)" value={formatNumber(s?.calls_30d ?? 0)} loading={stats.isLoading} tone="success"
          hint={s ? `Telegram: ${formatNumber(s.telegram_30d)}` : undefined} />
        <StatCard icon={Users} label="Bog'langan mijozlar (30 kun)" value={formatNumber(s?.unique_callers_30d ?? 0)} loading={stats.isLoading} tone="warning"
          hint="Ilovaga kirgan holda bog'langanlar" />
      </div>

      <FilterBar active={hasFilters} onReset={reset}>
        <SearchInput value={f.search ?? ''} onChange={(v) => setFilter('search', v)} placeholder="Model, egasi yoki telefon" />
        <FilterSelect label="Holat" value={f.is_active ?? ''} onChange={(v) => setFilter('is_active', v)}
          options={[{ value: 'true', label: 'Faol' }, { value: 'false', label: 'Nofaol' }]} />
      </FilterBar>

      {error && !data && <ErrorState onRetry={refetch} />}
      {isLoading && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-72" />)}</div>}
      {data?.results.length === 0 && <Card><EmptyState title="Mashinalar yo'q" description="Egasining roziligini olib, birinchi mashinani qo'shing." /></Card>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {data?.results.map((c) => (
          <Card key={c.uuid} className="overflow-hidden">
            <div className="relative aspect-video bg-muted">
              {c.images[0] ? <img src={c.images[0].url} alt={c.model_name} className="size-full object-cover" /> : <Car className="m-auto mt-16 size-8 text-muted-foreground" />}
              <span className="absolute bottom-2 right-2 rounded bg-background/90 px-1.5 text-xs">{c.images.length} rasm</span>
            </div>
            <div className="space-y-3 p-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 font-medium">
                  {c.model_name}{c.year ? ` · ${c.year}` : ''}
                  <Pill tone="muted">{c.color_label}</Pill>
                  {c.decorated && <Pill tone="primary">Bezak bilan</Pill>}
                </div>
                <div className="text-sm text-muted-foreground">{c.role_label} · To'y kuni: {price(c.price_wedding_day)}</div>
                <div className="text-sm">{c.owner_name} · {formatPhone(c.owner_phone)}{c.telegram_username && <span className="text-muted-foreground"> · @{c.telegram_username}</span>}</div>
              </div>
              <div className="flex gap-4 text-sm text-muted-foreground">
                <span className="flex items-center gap-1"><Eye className="size-4" />{formatNumber(c.views_count)}</span>
                <span className="flex items-center gap-1"><Phone className="size-4" />{formatNumber(c.calls_count)}</span>
                {c.telegram_username && <MessageCircle className="size-4" />}
              </div>
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-sm">
                  <Switch checked={c.is_active} onCheckedChange={(v) => update.mutate({ id: c.uuid, body: { is_active: v } })} />
                  {c.is_active ? 'Faol' : 'Nofaol'}
                </label>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setEdit(c)}>Tahrirlash</Button>
                  <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setDel(c)}>O'chirish</Button>
                </div>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {edit && <CarDialog car={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
      <ConfirmDialog open={!!del} onOpenChange={() => setDel(null)} destructive confirmLabel="O'chirish" title="Mashinani o'chirish"
        description={`«${del?.model_name}» (${del?.owner_name}) va uning rasmlari butunlay o'chiriladi. Vaqtincha yashirish uchun «Faol»ni o'chiring.`}
        onConfirm={() => remove.mutateAsync(del!.uuid)} />
    </>
  );
}
