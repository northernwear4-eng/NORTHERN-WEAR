import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { X } from 'lucide-react';
import { adminCareersApi, qk } from '@/lib/endpoints';
import { firstName } from '@/lib/format';
import { Button, Input, Modal } from '@/components/ui';
import { useCareersRefresh } from './shared';
import s from './careersAdmin.module.scss';

/**
 * "Mark hired": the applicant becomes a member of staff (their account gets
 * the staff role and a Staff record, ready for rota and order assignment)
 * and they get the welcome email.
 */
export function HireModal({ app, onClose }) {
  const open = !!app;
  const qc = useQueryClient();
  const navigate = useNavigate();
  const refresh = useCareersRefresh();
  const { data: detail } = useQuery({ queryKey: qk.adminApplication(app?.id), queryFn: () => adminCareersApi.application(app.id), enabled: open });
  const [title, setTitle] = useState('');
  const [skills, setSkills] = useState([]);
  const [skill, setSkill] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  // Prefill from the role and what they ticked on the form.
  useEffect(() => {
    if (!open || !detail) return;
    setTitle(detail.job?.title?.split(',')[0].replace(/\s*\(.*\)$/, '') || '');
    setSkills(detail.skills || []);
    setError(null);
  }, [open, detail]);

  const add = () => {
    const v = skill.trim();
    if (v && !skills.includes(v)) setSkills((all) => [...all, v]);
    setSkill('');
  };

  const submit = async (e) => {
    e?.preventDefault();
    if (title.trim().length < 2) return setError('What will their job title be?');
    setBusy(true);
    try {
      const res = await adminCareersApi.hire(app.id, { title: title.trim(), skills });
      qc.setQueryData(qk.adminApplication(app.id), res);
      refresh();
      qc.invalidateQueries({ queryKey: qk.adminStaff });
      toast.success(`${firstName(app.name)} is on the team`, { description: 'Their staff profile is ready. Set their hours under Staff.', action: { label: 'Open Staff', onClick: () => navigate('/admin/staff') } });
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
      title={`Hire ${app?.name || ''}`}
      description="They’ll get the staff role on their account, a staff profile for the rota, and the welcome email."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={busy}>
            Mark hired
          </Button>
        </>
      }
    >
      <form className={s.hireForm} onSubmit={submit} noValidate>
        <Input
          label="Job title"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setError(null);
          }}
          error={error}
          required
          autoFocus
        />
        <div>
          <p className={s.fieldLabel}>Skills on their profile</p>
          <ul className={s.chipEdit}>
            {skills.map((k) => (
              <li key={k}>
                {k}
                <button type="button" aria-label={`Remove ${k}`} onClick={() => setSkills((all) => all.filter((x) => x !== k))}>
                  <X size={12} />
                </button>
              </li>
            ))}
          </ul>
          <div className={s.addRow}>
            <Input
              label="Add a skill"
              value={skill}
              onChange={(e) => setSkill(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  add();
                }
              }}
            />
            <Button variant="secondary" onClick={add} disabled={!skill.trim()}>
              Add
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
