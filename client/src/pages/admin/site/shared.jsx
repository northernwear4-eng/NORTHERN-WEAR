import { useEffect } from 'react';
import { useForm, FormProvider } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { settingSchemas } from '@northwear/shared/schemas';
import { adminSiteApi, qk } from '@/lib/endpoints';
import { applyServerErrors } from '@/lib/forms';
import { Button, Card, CardHeader } from '@/components/ui';
import s from './site.module.scss';

export const useSettings = () => useQuery({ queryKey: qk.adminSettings, queryFn: adminSiteApi.settings, staleTime: 30_000 });

/**
 * One setting as a card with its own form and Save button. The form holds
 * `{ value }`, so numbers, lists and objects all work the same way; it is
 * checked with the same schema the API uses.
 */
export function SettingCard({ settingKey, value, title, description, savedMessage = 'Saved', children, footnote }) {
  const qc = useQueryClient();
  const form = useForm({ resolver: zodResolver(z.object({ value: settingSchemas[settingKey] })), mode: 'onTouched', defaultValues: { value } });
  const { handleSubmit, formState, reset, setError } = form;

  // A fresh copy from the server (another tab, or after saving) resets the form, unless it's mid-edit.
  useEffect(() => {
    if (!formState.isDirty) reset({ value });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const save = useMutation({
    mutationFn: (v) => adminSiteApi.saveSetting(settingKey, v.value),
    onSuccess: (res) => {
      qc.setQueryData(qk.adminSettings, (old) => (old ? { ...old, [settingKey]: res.value } : old));
      qc.invalidateQueries({ queryKey: qk.site });
      reset({ value: res.value });
      toast.success(savedMessage);
    },
    onError: (err) => {
      const fields = err.fields && Object.fromEntries(Object.entries(err.fields).map(([k, m]) => [k === '_' ? 'value' : `value.${k}`, m]));
      if (!applyServerErrors({ fields }, setError)) toast.error('That didn’t save', { description: err.message });
    },
  });

  return (
    <Card className={s.settingCard}>
      <CardHeader title={title} description={description} />
      <FormProvider {...form}>
        <form onSubmit={handleSubmit((v) => save.mutate(v))} noValidate className={s.settingForm}>
          {children(form)}
          <div className={s.settingFoot}>
            {footnote ? <p className={s.footnote}>{footnote}</p> : <span />}
            <div className={s.settingActions}>
              {formState.isDirty && (
                <Button variant="ghost" onClick={() => reset({ value })} disabled={save.isPending}>
                  Discard
                </Button>
              )}
              <Button type="submit" loading={save.isPending} disabled={!formState.isDirty}>
                Save changes
              </Button>
            </div>
          </div>
        </form>
      </FormProvider>
    </Card>
  );
}

/** Reads a nested error message: err(errors, 'value.hero.0.title'). */
export const err = (errors, path) => path.split('.').reduce((o, k) => o?.[k], errors)?.message;
