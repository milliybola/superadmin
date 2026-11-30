import { useEffect, useMemo, useState } from 'react';
import { Circle, Map as YandexMap } from '@pbe/react-yandex-maps';
import { Flame, MapPin } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader } from '@/shared/components/PageHeader';
import { ErrorState } from '@/shared/components/State';
import { ChipTabs } from '@/shared/components/Filters';
import { Pill } from '@/shared/components/Pill';
import { cn } from '@/lib/utils';
import { formatMoney, formatNumber } from '@/shared/lib/format';
import { getNominalByCoords } from '@/features/locations/services/geocode';
import { useOrdersHeatmap } from '../hooks';
import type { HeatPoint } from '../api';

/** Nuqtalar bo'lmaganda xarita markazi: G'allaorol */
const GALLAOROL: [number, number] = [40.0158, 67.5869];
/** Katak balandligi graduslarda (~130 m) — shu radiusdagi buyurtmalar bitta "nuqta"ga yig'iladi */
const CELL_LAT = 0.0012;

interface Cell {
  key: string;
  lat: number;
  lon: number;
  count: number;
  sum: number;
}

/** Buyurtma nuqtalarini ~130 m li kataklarga yig'adi, eng gavjumi birinchi */
function aggregate(points: HeatPoint[]): Cell[] {
  const cells = new Map<string, Cell>();
  for (const [lat, lon, total] of points) {
    const cellLon = CELL_LAT / Math.cos((lat * Math.PI) / 180);
    const i = Math.round(lat / CELL_LAT);
    const j = Math.round(lon / cellLon);
    const key = `${i}:${j}`;
    let c = cells.get(key);
    if (!c) {
      c = { key, lat: i * CELL_LAT, lon: j * cellLon, count: 0, sum: 0 };
      cells.set(key, c);
    }
    c.count += 1;
    c.sum += total;
  }
  return [...cells.values()].sort((a, b) => b.count - a.count);
}

/** Zichlikka (0..1) qarab rang: yashil → sariq → to'q sariq → qizil */
const heatColor = (t: number) => (t >= 0.75 ? '#dc2626' : t >= 0.5 ? '#f97316' : t >= 0.25 ? '#f59e0b' : '#22c55e');

/** Nominatim manzilini qisqartiradi: birinchi 3 bo'lak yetadi */
const shortAddress = (full: string) => full.split(',').slice(0, 3).map((s) => s.trim()).join(', ');

/** Teskari geokod natijalari keshi (sahifa almashsa ham qayta so'ralmaydi) */
const addressCache = new Map<string, string>();

const DAY_TABS = [
  { value: '7', label: '7 kun' },
  { value: '30', label: '30 kun' },
  { value: '90', label: '90 kun' },
];

/** Qaynoq nuqtalar: buyurtmalar qayerdan ko'p kelayotganini xaritada ko'rsatadi. */
export default function OrdersHeatmapPage() {
  const [days, setDays] = useState('30');
  const [delivered, setDelivered] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [addresses, setAddresses] = useState<Record<string, string>>({});

  const { data, isLoading, error, refetch } = useOrdersHeatmap({
    days: Number(days),
    ...(delivered ? { status: delivered } : {}),
  });

  const cells = useMemo(() => aggregate(data?.points ?? []), [data]);
  const maxCount = cells[0]?.count ?? 1;
  const top = useMemo(() => cells.slice(0, 8), [cells]);

  // Eng qaynoq kataklarning manzilini sekin-asta (ketma-ket) so'rab boramiz
  useEffect(() => {
    let stopped = false;
    (async () => {
      for (const c of top) {
        if (addressCache.has(c.key)) {
          setAddresses((p) => (p[c.key] ? p : { ...p, [c.key]: addressCache.get(c.key)! }));
          continue;
        }
        const name = await getNominalByCoords(c.lat, c.lon, 'uz');
        if (stopped) return;
        if (name) {
          addressCache.set(c.key, shortAddress(name));
          setAddresses((p) => ({ ...p, [c.key]: addressCache.get(c.key)! }));
        }
      }
    })();
    return () => {
      stopped = true;
    };
  }, [top]);

  // Markaz — eng qaynoq katak: nuqtalar o'rtachasi olinsa, uzoq sinov
  // buyurtmalari markazni bo'sh dashtga surib yuboradi va xarita "bo'sh" ko'rinadi
  const center: [number, number] = useMemo(() => {
    const sel = cells.find((c) => c.key === selected);
    if (sel) return [sel.lat, sel.lon];
    if (cells[0]) return [cells[0].lat, cells[0].lon];
    return GALLAOROL;
  }, [cells, selected]);

  const totalSum = useMemo(() => (data?.points ?? []).reduce((s, p) => s + p[2], 0), [data]);

  if (error && !data) return <ErrorState onRetry={refetch} />;

  return (
    <>
      <PageHeader
        back={{ to: '/orders', label: 'Buyurtmalar' }}
        title="Qaynoq nuqtalar"
        description={data ? `${formatNumber(data.count)} ta buyurtma · ${formatMoney(totalSum)}` : 'Yuklanmoqda...'}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ChipTabs value={delivered} onChange={setDelivered} items={[
              { value: '', label: 'Hammasi' },
              { value: 'DELIVERED', label: 'Yetkazilganlar' },
            ]} />
            <ChipTabs value={days} onChange={setDays} items={DAY_TABS} />
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card className="overflow-hidden">
          {isLoading ? (
            <Skeleton className="h-[600px]" />
          ) : (
            <YandexMap
              state={{ center, zoom: selected ? 16 : 13 }}
              width="100%"
              height="600px"
              modules={['geoObject.addon.balloon', 'geoObject.addon.hint']}
            >
              {cells.map((c) => {
                const t = c.count / maxCount;
                return (
                  <Circle
                    key={c.key}
                    geometry={[[c.lat, c.lon], Math.min(60 + Math.sqrt(c.count) * 25, 240)]}
                    properties={{
                      hintContent: `${c.count} ta buyurtma`,
                      balloonContent: `<b>${c.count} ta buyurtma</b><br/>${formatMoney(c.sum)}<br/>${addresses[c.key] ?? ''}`,
                    }}
                    options={{
                      fillColor: heatColor(t),
                      fillOpacity: 0.35 + t * 0.3,
                      strokeColor: heatColor(t),
                      strokeOpacity: 0.8,
                      strokeWidth: 1,
                    }}
                    onClick={() => setSelected(c.key)}
                  />
                );
              })}
            </YandexMap>
          )}
          <div className="flex flex-wrap items-center gap-4 border-t px-4 py-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-green-500" />Kam</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-amber-500" />O'rtacha</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-orange-500" />Ko'p</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-red-600" />Eng qaynoq</span>
            <span className="ml-auto">Bitta doira ≈ 130 m radiusdagi buyurtmalar</span>
          </div>
        </Card>

        <Card className="h-fit overflow-hidden">
          <div className="flex items-center justify-between border-b px-4 py-3 text-sm font-semibold">
            <span className="inline-flex items-center gap-2"><Flame className="size-4 text-orange-500" />Eng qaynoq hududlar</span>
            <Pill tone={cells.length ? 'warning' : 'muted'}>{cells.length}</Pill>
          </div>
          <ul className="divide-y">
            {!isLoading && cells.length === 0 && (
              <li className="px-4 py-8 text-center text-sm text-muted-foreground">
                Bu davrda koordinatali buyurtma topilmadi
              </li>
            )}
            {top.map((c, idx) => (
              <li key={c.key}>
                <button
                  type="button"
                  onClick={() => setSelected(c.key)}
                  className={cn('w-full px-4 py-2.5 text-left hover:bg-accent', selected === c.key && 'bg-accent')}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-medium">
                      <span
                        className="inline-flex size-5 items-center justify-center rounded-full text-[11px] font-bold text-white"
                        style={{ backgroundColor: heatColor(c.count / maxCount) }}
                      >
                        {idx + 1}
                      </span>
                      {c.count} ta buyurtma
                    </span>
                    <span className="text-xs tabular-nums text-muted-foreground">{formatMoney(c.sum)}</span>
                  </div>
                  <div className="mt-0.5 flex items-start gap-1 text-xs text-muted-foreground">
                    <MapPin className="mt-0.5 size-3 shrink-0" />
                    <span className="truncate">{addresses[c.key] ?? `${c.lat.toFixed(5)}, ${c.lon.toFixed(5)}`}</span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
