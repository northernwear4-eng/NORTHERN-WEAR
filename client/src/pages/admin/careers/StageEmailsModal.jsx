import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { RotateCcw } from 'lucide-react';
import { stageEmailsInput } from '@northwear/shared/schemas';
import { APPLICATION_STATUS_LABELS } from '@northwear/shared/constants';
import { adminCareersApi, qk } from '@/lib/endpoints';
import { Button, Input, Modal, Skeleton, Tabs, Textarea } from '@/components/ui';
import s from './careersAdmin.module.scss';

const KEYS = ['shortlisted', 'practical_test', 'interview', 'offer', 'hired', 'rejected'];
const SAMPLE = { firstName: 'Hadiza', job: 'Hand Embroiderer' };
const fill = (t = '') => t.replace(/\{\{\s*(firstName|job)\s*\}\}/g, (_, k) => SAMPLE[k]);

/** The email each stage sends. {{firstName}} and {{job}} are filled in for each applicant. */
export function StageEmailsModal({ open, onClose }) {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: qk.adminStageEmails, queryFn: adminCareersApi.stageEmails, enabled: open });
  const [tab, setTab] = useState('shortlisted');
  const [values, setValues] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open && data) setValues(structuredClone(data.templates));
    if (!open) setErrors({});
  }, [open, data]);

  const set = (key, field, v) => {
    setValues((all) => ({ ...all, [key]: { ...all[key], [field]: v } }));
    setErrors((e) => ({ ...e, [`${key}.${field}`]: undefined }));
  };
  const dirty = values && data && JSON.stringify(values) !== JSON.stringify(data.templates);

  const save = async () => {
    const r = stageEmailsInput.safeParse(values);
    if (!r.success) {
      const fe = {};
      for (const i of r.error.issues) fe[i.path.join('.')] ??= i.message;
      setErrors(fe);
      setTab(r.error.issues[0].path[0]);
      return;
    }
    setBusy(true);
    try {
      const saved = await adminCareersApi.saveStageEmails(r.data);
      qc.setQueryData(qk.adminStageEmails, (d) => ({ ...d, templates: saved.templates }));
      toast.success('Emails saved', { description: 'The next move uses the new wording.' });
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Stage emails"
      description="Sent when you move someone into a stage (if emails are on). Write {{firstName}} and {{job}} where their name and the role should go."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} loading={busy} disabled={!dirty}>
            Save emails
          </Button>
        </>
      }
    >
      {(isLoading || !values) && <Skeleton height={320} radius={12} />}
      {values && (
        <Tabs
          value={tab}
          onChange={setTab}
          items={KEYS.map((k) => ({
            id: k,
            label: APPLICATION_STATUS_LABELS[k],
            content: (
              <div className={s.emailEdit}>
                <Input label="Subject" value={values[k].subject} onChange={(e) => set(k, 'subject', e.target.value)} error={errors[`${k}.subject`]} maxLength={160} />
                <Textarea label="Message" rows={9} value={values[k].body} onChange={(e) => set(k, 'body', e.target.value)} error={errors[`${k}.body`]} maxLength={4000} hint="Leave a blank line between paragraphs." />
                <div className={s.emailPreview} aria-label="Preview">
                  <p className={s.previewLabel}>Preview</p>
                  <p className={s.previewSubject}>{fill(values[k].subject)}</p>
                  {fill(values[k].body)
                    .split(/\n{2,}/)
                    .filter(Boolean)
                    .map((p, i) => (
                      <p key={i}>{p}</p>
                    ))}
                </div>
                {JSON.stringify(values[k]) !== JSON.stringify(data.defaults[k]) && (
                  <Button variant="ghost" size="sm" iconLeft={<RotateCcw size={14} />} onClick={() => setValues((all) => ({ ...all, [k]: { ...data.defaults[k] } }))}>
                    Use our original wording
                  </Button>
                )}
              </div>
            ),
          }))}
        />
      )}
    </Modal>
  );
}
