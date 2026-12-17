import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { DataTable, type Column } from '@/shared/components/DataTable';
import { ChipTabs, FilterBar, SearchInput } from '@/shared/components/Filters';
import { PageHeader } from '@/shared/components/PageHeader';
import { Pill } from '@/shared/components/Pill';
import { useListParams } from '@/shared/hooks/useListParams';
import { formatDateTime, formatMoney, formatPhone, timeAgo } from '@/shared/lib/format';
import { ORDER_STATUSES, rideOrderHooks, rideTripHooks, type RideOrder, type RideTrip } from '../api';

type Tab = 'taxi' | 'parcel' | 'request' | 'trips';
const TAB_KINDS: Record<Exclude<Tab, 'trips'>, string> = {
  taxi: 'CITY_TAXI',
  parcel: 'CITY_PARCEL,INTERCITY_PARCEL',
  request: 'INTERCITY_REQUEST',
};
const ACTOR: Record<string, string> = { CUSTOMER: 'Mijoz', DRIVER: 'Haydovchi', ADMIN: 'Admin', SYSTEM: 'Tizim' };
const statusOf = (s: string) => ORDER_STATUSES.find((x) => x.value === s);
const FINAL = ['COMPLETED', 'CANCELLED', 'EXPIRED'];

function route(o: RideOrder) {
  if (o.from_city_name) return `${o.from_city_name} → ${o.to_city_name}`;
  return `${o.from_address} → ${o.to_address}`;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex justify-between gap-4 border-b py-1.5 text-sm last:border-0"><span className="text-muted-foreground">{label}</span><span className="text-right">{children}</span></div>;
}

function OrderDialog({ uuid, onClose }: { uuid: string; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: o, isLoading } = rideOrderHooks.useDetail(uuid);
  const { act } = rideOrderHooks.useMutations();
  const [cancel, setCancel] = useState(false);
  const st = o && statusOf(o.status);

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        {isLoading || !o ? <div className="flex h-48 items-center justify-center"><Loader2 className="size-6 animate-spin" /></div> : (
          <div className="space-y-4">
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2">#{o.id} · {o.kind_label} {st && <Pill tone={st.tone}>{st.label}</Pill>}</DialogTitle>
            </DialogHeader>
            <div>
              <Row label="Mijoz">{o.customer_name || '—'} · {formatPhone(o.customer_phone)}</Row>
              <Row label="Qayerdan">{o.from_city_name ? `${o.from_city_name}, ` : ''}{o.from_address}</Row>
              <Row label="Qayerga">{o.to_city_name ? `${o.to_city_name}, ` : ''}{o.to_address}</Row>
              {o.distance_km && <Row label="Masofa">{Number(o.distance_km).toFixed(1)} km{o.duration_min ? ` · ~${o.duration_min} daq` : ''}</Row>}
              <Row label="Narx"><b>{formatMoney(o.price)}</b> · naqd</Row>
              {o.kind === 'CITY_TAXI' && <Row label="Tarif">{o.tariff_name}{o.women_only ? ' · ayol haydovchi' : ''}</Row>}
              {o.kind === 'INTERCITY_REQUEST' && <Row label="Yo'lovchi">{o.seats} kishi{o.window_from ? ` · ${formatDateTime(o.window_from)} – ${formatDateTime(o.window_until)}` : ''}</Row>}
              {o.parcel_size_label && <Row label="Posilka">{o.parcel_size_label}{o.parcel_description ? ` · ${o.parcel_description}` : ''}</Row>}
              {o.receiver_phone && <Row label="Qabul qiluvchi">{o.receiver_name} · {formatPhone(o.receiver_phone)}</Row>}
              {o.comment && <Row label="Izoh">{o.comment}</Row>}
              <Row label="Haydovchi">{o.driver ? `${o.driver.full_name} · ${o.driver.car_color} ${o.driver.car_model} · ${o.driver.plate} · ${formatPhone(o.driver.phone)}` : '—'}</Row>
              {o.cancel_reason && <Row label="Bekor qilish sababi">{ACTOR[o.cancelled_by] ?? o.cancelled_by}: {o.cancel_reason}</Row>}
              {o.customer_rating && <Row label="Baho">{'⭐'.repeat(o.customer_rating)} {o.customer_review}</Row>}
              <Row label="Yaratilgan">{formatDateTime(o.created_at)}</Row>
            </div>
            {!!o.events?.length && (
              <div>
                <div className="mb-2 text-sm font-medium">Jurnal</div>
                <ol className="space-y-1.5 text-sm">
                  {o.events.map((e, i) => (
                    <li key={i} className="flex gap-3"><span className="w-32 shrink-0 text-muted-foreground">{formatDateTime(e.created_at)}</span>
                      <span>{ACTOR[e.actor] ?? e.actor}{e.actor_name ? ` (${e.actor_name})` : ''}: {statusOf(e.to_status)?.label ?? e.to_status}{e.note ? ` — ${e.note}` : ''}</span></li>
                  ))}
                </ol>
              </div>
            )}
            {!!o.offers?.length && (
              <div>
                <div className="mb-2 text-sm font-medium">Takliflar</div>
                <ul className="space-y-1 text-sm">
                  {o.offers.map((x, i) => <li key={i}>{x.driver.full_name} · {x.driver.plate}{x.distance_km ? ` · ${Number(x.distance_km).toFixed(1)} km` : ''} — {x.status_label}</li>)}
                </ul>
              </div>
            )}
            {!FINAL.includes(o.status) && (
              <div className="flex justify-end border-t pt-4"><Button variant="outline" className="text-destructive" onClick={() => setCancel(true)}>Bekor qilish</Button></div>
            )}
          </div>
        )}
        <ConfirmDialog open={cancel} onOpenChange={setCancel} destructive title="Buyurtmani bekor qilish" confirmLabel="Bekor qilish"
          description="Mijoz va haydovchi xabardor qilinadi." reason={{ label: 'Sabab', required: true }}
          onConfirm={async (reason) => {
            const d = await act.mutateAsync({ id: uuid, name: 'cancel', body: { reason }, message: 'Bekor qilindi' });
            qc.setQueryData(['ride-orders', 'detail', uuid], d);
          }} />
      </DialogContent>
    </Dialog>
  );
}

function TripDialog({ uuid, onClose }: { uuid: string; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: t, isLoading } = rideTripHooks.useDetail(uuid);
  const { act } = rideTripHooks.useMutations();
  const [cancel, setCancel] = useState(false);

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        {isLoading || !t ? <div className="flex h-48 items-center justify-center"><Loader2 className="size-6 animate-spin" /></div> : (
          <div className="space-y-4">
            <DialogHeader><DialogTitle>{t.from_city_name} → {t.to_city_name} · {formatDateTime(t.departure_at)}</DialogTitle></DialogHeader>
            <div>
              <Row label="Haydovchi">{t.driver.full_name} · {t.driver.car_color} {t.driver.car_model} · {t.driver.plate} · {formatPhone(t.driver.phone)}</Row>
              <Row label="O'rinlar">{t.seats_taken} / {t.seats_total} band</Row>
              <Row label="Bir o'rin">{formatMoney(t.seat_price)}</Row>
              <Row label="Qo'shimcha">{[t.accepts_parcels && 'posilka oladi', t.has_ac && 'konditsioner', t.instant_booking && 'darhol band qilish'].filter(Boolean).join(' · ') || '—'}</Row>
              <Row label="Holat">{t.status_label}{t.cancel_reason ? ` — ${t.cancel_reason}` : ''}</Row>
            </div>
            <div>
              <div className="mb-2 text-sm font-medium">Band qilishlar</div>
              {t.bookings?.length ? (
                <ul className="space-y-1.5 text-sm">
                  {t.bookings.map((b) => <li key={b.uuid} className="flex justify-between gap-3"><span>{b.customer_name || formatPhone(b.customer_phone)} · {b.whole_car ? 'butun mashina' : `${b.seats} o'rin`}</span><span>{formatMoney(b.price)} · {b.status_label}</span></li>)}
                </ul>
              ) : <p className="text-sm text-muted-foreground">Hali yo'q</p>}
            </div>
            {!!t.parcels?.length && (
              <div>
                <div className="mb-2 text-sm font-medium">Posilkalar</div>
                <ul className="space-y-1.5 text-sm">{t.parcels.map((p) => <li key={p.uuid}>#{p.id} · {p.parcel_size_label} · {formatMoney(p.price)} · {p.status_label}</li>)}</ul>
              </div>
            )}
            {(t.status === 'OPEN' || t.status === 'DEPARTED') && (
              <div className="flex justify-end border-t pt-4"><Button variant="outline" className="text-destructive" onClick={() => setCancel(true)}>Qatnovni bekor qilish</Button></div>
            )}
          </div>
        )}
        <ConfirmDialog open={cancel} onOpenChange={setCancel} destructive title="Qatnovni bekor qilish" confirmLabel="Bekor qilish"
          description="Band qilishlar bekor bo'ladi, olinmagan posilkalar qaytadan haydovchi qidirishga tushadi." reason={{ label: 'Sabab', required: true }}
          onConfirm={async (reason) => {
            const d = await act.mutateAsync({ id: uuid, name: 'cancel', body: { reason }, message: 'Qatnov bekor qilindi' });
            qc.setQueryData(['ride-trips', 'detail', uuid], d);
          }} />
      </DialogContent>
    </Dialog>
  );
}

function OrdersTable({ tab }: { tab: Exclude<Tab, 'trips'> }) {
  const { params, update } = useListParams();
  const status = params.filters.status ?? 'active';
  const search = params.filters.search ?? '';
  const q = rideOrderHooks.useList({ page: params.page, page_size: params.pageSize, kind: TAB_KINDS[tab], status: status === 'all' ? undefined : status, search: search || undefined }, { refetchMs: 20_000 });

  const columns: Column<RideOrder>[] = [
    { key: 'id', header: '#', cell: (o) => <span className="font-medium">#{o.id}</span> },
    { key: 'route', header: "Yo'nalish", cell: (o) => <div className="max-w-xs"><div className="truncate">{route(o)}</div><div className="text-xs text-muted-foreground">{o.kind_label}{o.kind === 'CITY_TAXI' ? ` · ${o.tariff_name}${o.women_only ? ' · 👩' : ''}` : ''}{o.parcel_size_label ? ` · ${o.parcel_size_label}` : ''}</div></div> },
    { key: 'customer', header: 'Mijoz', hideBelow: 'md', cell: (o) => formatPhone(o.customer_phone) },
    { key: 'driver', header: 'Haydovchi', hideBelow: 'lg', cell: (o) => o.driver ? <div><div>{o.driver.full_name}</div><div className="text-xs text-muted-foreground">{o.driver.plate}</div></div> : '—' },
    { key: 'price', header: 'Narx', align: 'right', cell: (o) => formatMoney(o.price) },
    { key: 'status', header: 'Holat', cell: (o) => { const s = statusOf(o.status); return s ? <Pill tone={s.tone}>{s.label}</Pill> : o.status; } },
    { key: 'created', header: 'Vaqt', hideBelow: 'xl', cell: (o) => <span className="text-sm text-muted-foreground">{timeAgo(o.created_at)}</span> },
  ];

  return (
    <>
      <FilterBar active={status !== 'active' || !!search} onReset={() => update({ status: null, search: null })}>
        <ChipTabs value={status === 'active' ? '' : status} onChange={(v) => update({ status: v || null })} items={[
          { value: '', label: 'Faol' },
          { value: 'COMPLETED', label: 'Yakunlangan' },
          { value: 'CANCELLED', label: 'Bekor qilingan' },
          { value: 'EXPIRED', label: 'Haydovchi topilmagan' },
          { value: 'all', label: 'Hammasi' },
        ]} />
        <SearchInput value={search} onChange={(v) => update({ search: v })} placeholder="Telefon yoki #raqam" className="w-56" />
      </FilterBar>
      <DataTable columns={columns} rows={q.data?.results} rowKey={(o) => o.uuid} loading={q.isLoading} error={q.error} onRetry={() => q.refetch()}
        onRowClick={(o) => update({ order: o.uuid }, false)} page={params.page} pageSize={params.pageSize} total={q.data?.count ?? 0}
        onPageChange={(p) => update({ page: p }, false)} emptyTitle="Buyurtma yo'q" emptyDescription="Mijozlar SuperApp'dan buyurtma berganda shu yerda ko'rinadi." />
      {params.filters.order && <OrderDialog uuid={params.filters.order} onClose={() => update({ order: null }, false)} />}
    </>
  );
}

function TripsTable() {
  const { params, update } = useListParams();
  const upcoming = params.filters.upcoming !== 'false';
  const search = params.filters.search ?? '';
  const q = rideTripHooks.useList({ page: params.page, page_size: params.pageSize, upcoming: upcoming ? 'true' : undefined, search: search || undefined });

  const columns: Column<RideTrip>[] = [
    { key: 'route', header: "Yo'nalish", cell: (t) => <span className="font-medium">{t.from_city_name} → {t.to_city_name}</span> },
    { key: 'time', header: "Jo'nash", cell: (t) => formatDateTime(t.departure_at) },
    { key: 'driver', header: 'Haydovchi', hideBelow: 'md', cell: (t) => <div><div>{t.driver.full_name}</div><div className="text-xs text-muted-foreground">{t.driver.car_model} · {t.driver.plate}</div></div> },
    { key: 'seats', header: "O'rinlar", align: 'center', cell: (t) => `${t.seats_taken}/${t.seats_total}` },
    { key: 'price', header: "O'rin narxi", align: 'right', cell: (t) => formatMoney(t.seat_price) },
    { key: 'status', header: 'Holat', cell: (t) => <Pill tone={t.status === 'OPEN' ? 'info' : t.status === 'CANCELLED' ? 'danger' : t.status === 'COMPLETED' ? 'success' : 'primary'}>{t.status_label}</Pill> },
  ];

  return (
    <>
      <FilterBar>
        <ChipTabs value={upcoming ? '' : 'false'} onChange={(v) => update({ upcoming: v || null })} items={[{ value: '', label: 'Kelgusi' }, { value: 'false', label: 'Hammasi' }]} />
        <SearchInput value={search} onChange={(v) => update({ search: v })} placeholder="Shahar, telefon yoki raqam" className="w-60" />
      </FilterBar>
      <DataTable columns={columns} rows={q.data?.results} rowKey={(t) => t.uuid} loading={q.isLoading} error={q.error} onRetry={() => q.refetch()}
        onRowClick={(t) => update({ trip: t.uuid }, false)} page={params.page} pageSize={params.pageSize} total={q.data?.count ?? 0}
        onPageChange={(p) => update({ page: p }, false)} emptyTitle="Qatnov yo'q" emptyDescription="Haydovchilar MilliyPro'dan qatnov e'lon qilganda shu yerda ko'rinadi." />
      {params.filters.trip && <TripDialog uuid={params.filters.trip} onClose={() => update({ trip: null }, false)} />}
    </>
  );
}

export default function RideOrdersPage() {
  const { params, reset, update } = useListParams();
  const tab = (params.filters.tab as Tab) || 'taxi';
  const setTab = (t: string) => { reset(); if (t !== 'taxi') update({ tab: t }); };

  return (
    <div>
      <PageHeader title="Taksi va pochta buyurtmalari" back={{ to: '/rides', label: 'Taksi va pochta' }} />
      <div className="mb-4">
        <ChipTabs value={tab} onChange={setTab} items={[
          { value: 'taxi', label: 'Shahar taksisi' },
          { value: 'parcel', label: 'Pochta' },
          { value: 'request', label: "Shaharlararo so'rovlar" },
          { value: 'trips', label: 'Qatnovlar' },
        ]} />
      </div>
      {tab === 'trips' ? <TripsTable key="trips" /> : <OrdersTable key={tab} tab={tab} />}
    </div>
  );
}
