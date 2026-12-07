import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import apiClient from '@/core/api/client';
import { ENDPOINTS } from '@/core/config/constants';
import { Field } from '@/shared/components/Field';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';

interface AssistantSettings {
  enabled: boolean;
  daily_limit: number;
  today: { messages: number; users: number; off_topic: number };
}

const KEY = ['assistant-settings'] as const;

/** AI yordamchi (SuperApp va sayt): yoqish/o'chirish, mijozga kunlik xabar limiti, bugungi raqamlar */
export function AssistantCard() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: KEY,
    queryFn: async (): Promise<AssistantSettings> => (await apiClient.get(ENDPOINTS.ADMIN.ASSISTANT_SETTINGS)).data,
  });
  const [limit, setLimit] = useState<string | null>(null);
  const [confirmOn, setConfirmOn] = useState(false);

  const save = useMutation({
    mutationFn: async (body: Partial<Pick<AssistantSettings, 'enabled' | 'daily_limit'>>): Promise<AssistantSettings> =>
      (await apiClient.patch(ENDPOINTS.ADMIN.ASSISTANT_SETTINGS, body)).data,
    onSuccess: (d, body) => {
      qc.setQueryData(KEY, d);
      setLimit(null);
      toast.success(body.enabled === undefined ? 'Limit saqlandi' : d.enabled ? 'Yordamchi yoqildi' : "Yordamchi o'chirildi");
    },
  });

  const current = q.data ? String(q.data.daily_limit) : '';
  const shown = limit ?? current;
  const n = Number(shown);
  const invalid = shown.trim() === '' || !Number.isInteger(n) || n < 1 || n > 200;

  return (
    <Card className="mt-6 max-w-xl">
      <CardHeader>
        <CardTitle className="text-base">AI yordamchi</CardTitle>
        <CardDescription>
          Ilova va saytdagi sariq yordamchi tugmasi (faqat kirgan mijozlarga). O'chiq bo'lsa tugma hech kimga ko'rinmaydi.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {q.isLoading ? <Skeleton className="h-24" /> : q.error || !q.data ? (
          <p className="text-sm text-destructive">Yuklab bo'lmadi. <button type="button" className="underline" onClick={() => q.refetch()}>Qayta urinish</button></p>
        ) : (
          <>
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium">{q.data.enabled ? 'Yoqilgan' : "O'chiq"}</p>
                <p className="text-xs text-muted-foreground">O'zgarish darhol amal qiladi va audit jurnaliga yoziladi</p>
              </div>
              <Switch
                checked={q.data.enabled}
                disabled={save.isPending}
                onCheckedChange={(v) => (v ? setConfirmOn(true) : save.mutate({ enabled: false }))}
              />
            </div>

            <form className="flex items-end gap-3" onSubmit={(e) => {
              e.preventDefault();
              if (!invalid && shown !== current) save.mutate({ daily_limit: n });
            }}>
              <Field label="Bitta mijozga kunlik xabar" className="flex-1"
                error={invalid ? '1 dan 200 gacha butun son' : undefined} hint="Begona savollar ham limitdan ayiriladi">
                <Input inputMode="numeric" value={shown} onChange={(e) => setLimit(e.target.value)} />
              </Field>
              <Button type="submit" disabled={invalid || shown === current || save.isPending} className="mb-5">
                {save.isPending ? 'Saqlanmoqda...' : 'Saqlash'}
              </Button>
            </form>

            <div className="grid grid-cols-3 gap-3 text-center">
              {[
                ['Bugun xabar', q.data.today.messages],
                ['Mijoz', q.data.today.users],
                ['Begona savol', q.data.today.off_topic],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border p-3">
                  <p className="text-xl font-semibold">{value}</p>
                  <p className="text-xs text-muted-foreground">{label}</p>
                </div>
              ))}
            </div>
          </>
        )}
      </CardContent>

      <ConfirmDialog
        open={confirmOn}
        onOpenChange={setConfirmOn}
        title="Yordamchini yoqish"
        description="Yoqishdan oldin serverda «python manage.py assistant_eval» sinovi o'tkazilgan va GEMINI_API_KEY o'rnatilgan bo'lishi kerak. Yoqilsa, tugma barcha kirgan mijozlarga ko'rinadi."
        confirmLabel="Yoqish"
        onConfirm={() => save.mutateAsync({ enabled: true })}
      />
    </Card>
  );
}
