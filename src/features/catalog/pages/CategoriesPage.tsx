import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PageHeader } from '@/shared/components/PageHeader';
import { DataTable, type Column } from '@/shared/components/DataTable';
import { ChipTabs, FilterBar, SearchInput } from '@/shared/components/Filters';
import { FormDialog } from '@/shared/components/FormDialog';
import { Field, SwitchField } from '@/shared/components/Field';
import { applyServerErrors } from '@/shared/lib/formErrors';
import { ImageInput } from '@/shared/components/ImageInput';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { Pill } from '@/shared/components/Pill';
import { useListParams } from '@/shared/hooks/useListParams';
import { categoryHooks, type Category } from '../api';
import { CategoryAttributesDialog } from '../components/CategoryAttributesDialog';

// «Kim uchun» — hamkor turi va do'kon yo'nalishi bitta tanlovda (API'ga partner_type + shop_kind bo'lib ketadi)
type Audience = 'RESTAURANT' | 'GROCERY' | 'MARKET';
const AUDIENCES: Record<Audience, string> = { RESTAURANT: 'Restoranlar', GROCERY: "Oziq-ovqat do'konlari", MARKET: 'MilliyMarket' };
const toApi = (a: Audience) => (a === 'RESTAURANT'
  ? { partner_type: 'RESTAURANT', shop_kind: 'GROCERY' }
  : { partner_type: 'SHOP', shop_kind: a });
const audienceOf = (c: Pick<Category, 'partner_type' | 'shop_kind'>): Audience =>
  (c.partner_type === 'SHOP' ? (c.shop_kind === 'MARKET' ? 'MARKET' : 'GROCERY') : 'RESTAURANT');

const schema = z.object({
  name: z.string().trim().min(2, 'Nomini kiriting').max(120),
  audience: z.enum(['RESTAURANT', 'GROCERY', 'MARKET']),
  category_type: z.enum(['main', 'extra']),
  /** '' — asosiy kategoriya, aks holda ota kategoriya uuid'si */
  parent: z.string(),
  description: z.string().max(1000),
  is_active: z.boolean(),
});
type Values = z.infer<typeof schema>;
const EMPTY: Values = { name: '', audience: 'RESTAURANT', category_type: 'main', parent: '', description: '', is_active: true };

const CATEGORY_TYPES: Record<string, string> = { main: 'Asosiy', extra: "Qo'shimcha (add-on)" };

function CategoryDialog({ category, onClose, defaults }: { category?: Category; onClose: () => void; defaults?: Partial<Values> }) {
  const { create, update } = categoryHooks.useMutations();
  const [logo, setLogo] = useState<File | null>(null);
  const { register, handleSubmit, control, setError, setValue, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema),
    values: category
      ? { name: category.name, audience: audienceOf(category), category_type: category.category_type, parent: category.parent ?? '', description: category.description ?? '', is_active: category.is_active }
      : { ...EMPTY, ...defaults },
  });
  const audience = useWatch({ control, name: 'audience' });
  // Ota kategoriya — shu yo'nalishdagi asosiy (o'z otasi yo'q) kategoriyalar
  const parentsQ = categoryHooks.useList({ ...toApi(audience), top: 'true', page_size: 200, ordering: 'name' });
  const parents = (parentsQ.data?.results ?? []).filter((c) => c.uuid !== category?.uuid);
  const hasChildren = (category?.children_count ?? 0) > 0;

  const submit = handleSubmit(async ({ audience, parent, ...rest }) => {
    const v = { ...rest, ...toApi(audience), parent: parent || null };
    let body: unknown = v;
    if (logo) {
      const fd = new FormData();
      Object.entries(v).forEach(([k, val]) => fd.append(k, val == null ? '' : String(val)));
      fd.append('logo', logo);
      body = fd;
    }
    try {
      if (category) await update.mutateAsync({ id: category.uuid, body });
      else await create.mutateAsync(body);
      onClose();
    } catch (e) {
      applyServerErrors(e, setError, ['name', 'category_type', 'parent', 'description', 'is_active']);
    }
  });

  return (
    <FormDialog open onOpenChange={onClose} onSubmit={submit} submitting={create.isPending || update.isPending}
      title={category ? 'Kategoriyani tahrirlash' : 'Yangi kategoriya'}>
      <Field label="Nomi" required error={errors.name?.message}><Input {...register('name')} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Qaysi hamkorlar uchun">
          <Controller control={control} name="audience" render={({ field }) => (
            <Select value={field.value} onValueChange={(v) => { field.onChange(v); setValue('parent', ''); }}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(AUDIENCES).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
            </Select>
          )} />
        </Field>
        <Field label="Turi">
          <Controller control={control} name="category_type" render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(CATEGORY_TYPES).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
            </Select>
          )} />
        </Field>
      </div>
      <Field label="Ota kategoriya" error={errors.parent?.message}
        hint={hasChildren ? "Bu kategoriyaning o'z subkategoriyalari bor — u asosiy bo'lib qoladi." : "Tanlansa — subkategoriya bo'ladi (masalan, Elektronika › Zaryadlovchilar)."}>
        <Controller control={control} name="parent" render={({ field }) => (
          <Select value={field.value || 'none'} onValueChange={(v) => field.onChange(v === 'none' ? '' : v)} disabled={hasChildren}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Yo'q — asosiy kategoriya</SelectItem>
              {parents.map((p) => <SelectItem key={p.uuid} value={p.uuid}>{p.name}</SelectItem>)}
            </SelectContent>
          </Select>
        )} />
      </Field>
      <Field label="Tavsif" error={errors.description?.message}><Textarea rows={2} {...register('description')} /></Field>
      <Field label="Logo"><ImageInput current={category?.logo} onChange={setLogo} aspect="aspect-square max-w-[140px]" label="Logo yuklash" /></Field>
      <Controller control={control} name="is_active" render={({ field }) => (
        <SwitchField label="Faol" checked={field.value} onChange={field.onChange} />
      )} />
    </FormDialog>
  );
}

export default function CategoriesPage() {
  const { params, query, setFilter, setPage, setPageSize, setOrdering, update: setParams, reset, hasFilters } = useListParams({ ordering: 'name' });
  const { data, isLoading, isFetching, error, refetch } = categoryHooks.useList(query);
  const { update, remove } = categoryHooks.useMutations();
  const [edit, setEdit] = useState<Category | 'new' | null>(null);
  const [del, setDel] = useState<Category | null>(null);
  const [newSub, setNewSub] = useState<Category | null>(null);
  const [attrs, setAttrs] = useState<Category | null>(null);
  const f = params.filters;

  const columns: Column<Category>[] = [
    { key: 'name', header: 'Kategoriya', sortKey: 'name', cell: (c) => (
      <div className="flex items-center gap-3">
        <Avatar className="size-9 rounded-lg border">
          <AvatarImage src={c.logo ?? undefined} alt="" />
          <AvatarFallback className="rounded-lg bg-primary/10 text-xs text-primary">{c.name.slice(0, 2).toUpperCase()}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          {c.parent_name && <div className="text-xs text-muted-foreground">{c.parent_name} ›</div>}
          <div className="font-medium">{c.name}</div>
          {c.children_count > 0 && <div className="text-xs text-muted-foreground">{c.children_count} ta subkategoriya</div>}
          {c.shop_kind === 'MARKET' && c.attributes_count > 0 && <div className="text-xs text-muted-foreground">{c.attributes_count} ta xususiyat</div>}
        </div>
      </div>) },
    { key: 'type', header: 'Turi', hideBelow: 'md', cell: (c) => (
      <div className="text-sm">{AUDIENCES[audienceOf(c)]} · <span className="text-muted-foreground">{CATEGORY_TYPES[c.category_type] ?? c.category_type}</span></div>) },
    { key: 'count', header: 'Hamkorlar', sortKey: 'partners_count', align: 'right', cell: (c) => <span className="tabular-nums">{c.partners_count}</span> },
    { key: 'active', header: 'Holat', cell: (c) => (
      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
        <Switch checked={c.is_active} onCheckedChange={(v) => update.mutate({ id: c.uuid, body: { is_active: v } })} aria-label="Faol" />
        {!c.is_active && <Pill tone="muted">Nofaol</Pill>}
      </div>) },
    { key: 'actions', header: '', align: 'right', cell: (c) => (
      <div className="flex justify-end gap-2" onClick={(e) => e.stopPropagation()}>
        {!c.parent && c.category_type === 'main' && (
          <Button variant="ghost" size="sm" onClick={() => setNewSub(c)}>+ Subkategoriya</Button>
        )}
        {c.shop_kind === 'MARKET' && (
          <Button variant="ghost" size="sm" onClick={() => setAttrs(c)}>Xususiyatlar</Button>
        )}
        <Button variant="outline" size="sm" onClick={() => setEdit(c)}>Tahrirlash</Button>
        <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setDel(c)}>O'chirish</Button>
      </div>) },
  ];

  return (
    <>
      <PageHeader title="Kategoriyalar" description="Hamkorlar ulanadigan bazaviy kategoriyalar"
        actions={<Button onClick={() => setEdit('new')}><Plus className="mr-2 size-4" />Yangi kategoriya</Button>} />
      <div className="mb-4">
        <ChipTabs value={f.partner_type ? audienceOf({ partner_type: f.partner_type as Category['partner_type'], shop_kind: f.shop_kind as Category['shop_kind'] }) : ''}
          onChange={(v) => setParams(v ? toApi(v as Audience) : { partner_type: null, shop_kind: null })}
          items={[{ value: '', label: 'Hammasi' }, ...Object.entries(AUDIENCES).map(([value, label]) => ({ value, label }))]} />
      </div>
      <FilterBar active={hasFilters} onReset={reset}>
        <SearchInput value={f.search ?? ''} onChange={(v) => setFilter('search', v)} placeholder="Nomi bo'yicha..." className="w-[260px]" />
      </FilterBar>
      <DataTable columns={columns} rows={data?.results} rowKey={(c) => c.uuid} loading={isLoading || isFetching} error={error} onRetry={refetch}
        ordering={params.ordering} onOrderingChange={setOrdering}
        page={params.page} pageSize={params.pageSize} total={data?.count ?? 0} onPageChange={setPage} onPageSizeChange={setPageSize}
        emptyTitle="Kategoriyalar yo'q" />
      {edit && <CategoryDialog category={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
      {newSub && (
        <CategoryDialog defaults={{ audience: audienceOf(newSub), parent: newSub.uuid }} onClose={() => setNewSub(null)} />
      )}
      {attrs && <CategoryAttributesDialog category={attrs} onClose={() => setAttrs(null)} />}
      <ConfirmDialog open={!!del} onOpenChange={() => setDel(null)} destructive confirmLabel="O'chirish" title="Kategoriyani o'chirish"
        description={del?.partners_count ? `Kategoriyani ${del.partners_count} ta hamkor ishlatadi — o'chirib bo'lmaydi, nofaol qiling.` : del?.children_count ? `«${del.name}» ichida ${del.children_count} ta subkategoriya bor — avval ularni o'chiring yoki ko'chiring.` : `«${del?.name}» o'chiriladi.`}
        onConfirm={() => remove.mutateAsync(del!.uuid)} />
    </>
  );
}
