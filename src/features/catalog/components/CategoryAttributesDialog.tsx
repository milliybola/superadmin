import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FormDialog } from '@/shared/components/FormDialog';
import { Pill } from '@/shared/components/Pill';
import {
  getCategoryAttributes, saveCategoryAttributes,
  type AttributeKind, type Category, type CategoryAttribute,
} from '../api';

const KINDS: Record<AttributeKind, string> = { TEXT: 'Matn', NUMBER: 'Son', BOOL: "Ha / Yo'q", CHOICE: "Ro'yxat" };

/** Formadagi qator: ro'yxat qiymatlari vergul bilan bitta matnda tahrirlanadi */
type Row = Omit<CategoryAttribute, 'choices'> & { key: string; choicesText: string };

let seq = 0;
const toRow = (a: CategoryAttribute): Row => ({ ...a, key: a.uuid ?? `n${seq++}`, choicesText: a.choices.join(', ') });
const blank = (): Row => toRow({ name: '', group: '', kind: 'TEXT', unit: '', choices: [], required: false, filterable: false });

function errorText(e: unknown): string {
  const data = (e as { response?: { data?: unknown } })?.response?.data;
  if (data && typeof data === 'object') {
    const first = Object.values(data as Record<string, unknown>)[0];
    if (Array.isArray(first)) {
      const item = first[0];
      if (typeof item === 'string') return item;
      if (item && typeof item === 'object') {
        const inner = Object.values(item as Record<string, unknown>)[0];
        if (Array.isArray(inner) && typeof inner[0] === 'string') return inner[0];
      }
    }
  }
  return "Saqlab bo'lmadi";
}

function Editor({ category, initial, inherited, onClose }: {
  category: Category; initial: CategoryAttribute[]; inherited: CategoryAttribute[]; onClose: () => void;
}) {
  const qc = useQueryClient();
  const [rows, setRows] = useState<Row[]>(() => initial.map(toRow));
  const save = useMutation({
    mutationFn: () => saveCategoryAttributes(category.uuid, rows
      .filter((r) => r.name.trim())
      .map((r) => ({
        uuid: r.uuid,
        name: r.name.trim(),
        group: r.group.trim(),
        kind: r.kind,
        unit: r.unit.trim(),
        required: r.required,
        filterable: r.filterable,
        choices: r.kind === 'CHOICE' ? r.choicesText.split(',').map((c) => c.trim()).filter(Boolean) : [],
      }))),
    onSuccess: () => {
      toast.success('Shablon saqlandi');
      qc.invalidateQueries({ queryKey: ['categories'] });
      qc.invalidateQueries({ queryKey: ['category-attributes', category.uuid] });
      onClose();
    },
    onError: (e) => toast.error(errorText(e)),
  });

  const patch = (key: string, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const move = (i: number, d: -1 | 1) => setRows((rs) => {
    const j = i + d;
    if (j < 0 || j >= rs.length) return rs;
    const next = [...rs];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });

  return (
    <FormDialog open wide onOpenChange={onClose} submitting={save.isPending}
      onSubmit={(e) => { e.preventDefault(); save.mutate(); }}
      title={`Xususiyatlar: ${category.parent_name ? `${category.parent_name} › ` : ''}${category.name}`}
      description="Sotuvchi tovar qo'shganda shu maydonlar o'zi chiqadi. Majburiylari to'ldirilmagan tovar lentada pastroqda turadi.">
      {inherited.length > 0 && (
        <div className="rounded-lg border bg-muted/40 p-3">
          <div className="mb-2 text-xs font-medium text-muted-foreground">«{category.parent_name}» dan meros (u yerda tahrirlanadi)</div>
          <div className="flex flex-wrap gap-1.5">
            {inherited.map((a) => (
              <Pill key={a.uuid} tone="muted">{a.name}{a.required ? ' *' : ''}</Pill>
            ))}
          </div>
        </div>
      )}

      {rows.length === 0 && (
        <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          Hali xususiyat yo'q. Masalan: «Ichki xotira» (ro'yxat: 64, 128, 256 · GB).
        </div>
      )}

      <div className="space-y-3">
        {rows.map((r, i) => (
          <div key={r.key} className="rounded-lg border p-3">
            <div className="grid gap-2 sm:grid-cols-[1.4fr_1fr_0.9fr_0.6fr]">
              <Input value={r.name} onChange={(e) => patch(r.key, { name: e.target.value })} placeholder="Nomi, masalan: Ichki xotira" maxLength={80} />
              <Input value={r.group} onChange={(e) => patch(r.key, { group: e.target.value })} placeholder="Guruh (bo'sh — Asosiy)" maxLength={60} />
              <Select value={r.kind} onValueChange={(v) => patch(r.key, { kind: v as AttributeKind })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(KINDS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
              </Select>
              <Input value={r.unit} onChange={(e) => patch(r.key, { unit: e.target.value })} placeholder="Birlik" maxLength={20} />
            </div>
            {r.kind === 'CHOICE' && (
              <Input className="mt-2" value={r.choicesText} onChange={(e) => patch(r.key, { choicesText: e.target.value })}
                placeholder="Qiymatlar vergul bilan: 64, 128, 256" />
            )}
            <div className="mt-2 flex flex-wrap items-center gap-4 text-sm">
              <label className="flex items-center gap-2">
                <Switch checked={r.required} onCheckedChange={(v) => patch(r.key, { required: v })} /> Majburiy
              </label>
              <label className="flex items-center gap-2">
                <Switch checked={r.filterable} onCheckedChange={(v) => patch(r.key, { filterable: v })} /> Filtrda
              </label>
              <div className="ml-auto flex gap-1">
                <Button type="button" size="icon" variant="ghost" aria-label="Yuqoriga" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="size-4" /></Button>
                <Button type="button" size="icon" variant="ghost" aria-label="Pastga" disabled={i === rows.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-4" /></Button>
                <Button type="button" size="icon" variant="ghost" className="text-destructive" aria-label="O'chirish"
                  onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}><Trash2 className="size-4" /></Button>
              </div>
            </div>
          </div>
        ))}
      </div>
      <Button type="button" variant="outline" onClick={() => setRows((rs) => [...rs, blank()])}>
        <Plus className="mr-2 size-4" />Xususiyat qo'shish
      </Button>
    </FormDialog>
  );
}

/** MilliyMarket kategoriyasi xususiyatlari shabloni muharriri */
export function CategoryAttributesDialog({ category, onClose }: { category: Category; onClose: () => void }) {
  const q = useQuery({
    queryKey: ['category-attributes', category.uuid],
    queryFn: () => getCategoryAttributes(category.uuid),
  });
  if (!q.data) {
    return (
      <FormDialog open onOpenChange={onClose} onSubmit={(e) => e.preventDefault()} title={`Xususiyatlar: ${category.name}`}>
        <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
          {q.isError ? "Yuklab bo'lmadi" : <Loader2 className="size-5 animate-spin" />}
        </div>
      </FormDialog>
    );
  }
  return <Editor category={category} initial={q.data.own} inherited={q.data.inherited} onClose={onClose} />;
}
