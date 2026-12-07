import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Award, Download, ExternalLink, Plus, Search } from 'lucide-react';
import { ACADEMY } from '@northwear/shared/constants';
import { adminAcademyApi, qk } from '@/lib/endpoints';
import { formatDate } from '@/lib/format';
import { cohortDates } from '@/lib/academy';
import { useDebounced } from '@/hooks/useDebounced';
import { Seo } from '@/components/layout/Seo';
import { Badge, Button, Drawer, EmptyState, Input, Modal, Select, Table, Textarea } from '@/components/ui';
import { useAcademyRefresh } from './shared';
import cm from '../commerce.module.scss';
import s from './academyAdmin.module.scss';

/** For the rare case the rules don't fit: a transfer student, a lost record. */
function IssueModal({ open, onClose, onIssued }) {
  const refresh = useAcademyRefresh();
  const candidates = useQuery({ queryKey: ['admin', 'academy', 'candidates'], queryFn: adminAcademyApi.candidates, enabled: open });
  const [form, setForm] = useState({ enrollment: '', grade: '', reason: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  // Group by programme so the long list is scannable.
  const groups = useMemo(() => {
    const map = new Map();
    for (const c of candidates.data || []) map.set(c.programme, [...(map.get(c.programme) || []), c]);
    return [...map.entries()];
  }, [candidates.data]);

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.enrollment) errs.enrollment = 'Choose a student';
    if (form.reason.trim().length < 3) errs.reason = 'Say why you’re issuing this by hand';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const cert = await adminAcademyApi.issue({ enrollment: form.enrollment, grade: form.grade || undefined, reason: form.reason.trim() });
      refresh();
      toast.success(`Certificate ${cert.certNo} issued`, { description: `${cert.name} has been emailed their certificate.` });
      setForm({ enrollment: '', grade: '', reason: '' });
      onIssued(cert);
    } catch (err) {
      if (err.fields) setErrors(err.fields);
      else toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Issue a certificate by hand"
      description="Most certificates issue themselves when the rules are met. Use this only when they can’t, and say why: it’s kept on record."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="issue-cert" loading={busy}>
            Issue certificate
          </Button>
        </>
      }
    >
      <form id="issue-cert" onSubmit={submit} className={cm.drawerBody} noValidate>
        <Select label="Student" required error={errors.enrollment} value={form.enrollment} onChange={(e) => setForm({ ...form, enrollment: e.target.value })}>
          <option value="">{candidates.isLoading ? 'Loading…' : candidates.data?.length ? 'Choose a student' : 'Everyone active already has one'}</option>
          {groups.map(([programme, list]) => (
            <optgroup key={programme} label={programme}>
              {list.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.cohort} · {c.attendancePct}% attendance
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
        <Select
          label="Grade"
          value={form.grade}
          onChange={(e) => setForm({ ...form, grade: e.target.value })}
          placeholder="Work it out from their marks"
          options={ACADEMY.GRADE_BANDS.map((b) => ({ value: b.label, label: b.label }))}
        />
        <Textarea label="Reason" required rows={3} placeholder="Transferred from the Zaria workshop with all practicals completed." error={errors.reason} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
      </form>
    </Modal>
  );
}

function CertificatePanel({ cert, onChanged }) {
  const refresh = useAcademyRefresh();
  const [revoking, setRevoking] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const valid = cert.status === 'valid';

  const act = async (fn, message) => {
    setBusy(true);
    try {
      const updated = await fn();
      refresh();
      toast.success(message);
      setRevoking(false);
      setReason('');
      onChanged(updated);
    } catch (err) {
      setError(err.fields?.reason || err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={cm.drawerBody}>
      <div className={s.badgeRow}>
        {valid ? <Badge tone="success">Valid</Badge> : <Badge tone="outline">Revoked</Badge>}
        <Badge tone="gold">{cert.grade}</Badge>
        {cert.manual && <Badge>Issued by hand</Badge>}
      </div>
      <dl className={cm.kv} style={{ gridTemplateColumns: '1fr 1fr' }}>
        <div>
          <dt>Programme</dt>
          <dd>{cert.programme}</dd>
        </div>
        <div>
          <dt>Cohort</dt>
          <dd>{cert.cohort}</dd>
        </div>
        <div>
          <dt>Dates</dt>
          <dd>{cohortDates(cert)}</dd>
        </div>
        <div>
          <dt>Issued</dt>
          <dd>{formatDate(cert.issuedAt)}</dd>
        </div>
      </dl>
      {!valid && cert.revokedReason && (
        <p className={s.studentNote}>
          Revoked {cert.revokedAt ? formatDate(cert.revokedAt) : ''}: {cert.revokedReason}
        </p>
      )}
      <div className={cm.rowActions}>
        <Button
          variant="secondary"
          iconLeft={<Download size={15} />}
          loading={downloading}
          onClick={async () => {
            setDownloading(true);
            try {
              await adminAcademyApi.certificatePdf(cert);
            } catch (err) {
              toast.error(err.message);
            } finally {
              setDownloading(false);
            }
          }}
        >
          PDF
        </Button>
        <Button variant="ghost" href={`/verify/${cert.certNo}`} target="_blank" rel="noreferrer" iconLeft={<ExternalLink size={15} />}>
          Verification page
        </Button>
      </div>

      <section className={cm.panel}>
        {valid ? (
          revoking ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (reason.trim().length < 3) return setError('Give a reason; it shows on the verification page');
                act(() => adminAcademyApi.revoke(cert.id, reason.trim()), `${cert.certNo} revoked`);
              }}
              className={cm.drawerBody}
              noValidate
            >
              <Textarea label="Why is it being revoked?" hint="Shown on the public verification page, so keep it factual." rows={3} required autoFocus value={reason} error={error} onChange={(e) => setReason(e.target.value)} />
              <div className={cm.drawerActions}>
                <Button variant="ghost" onClick={() => setRevoking(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="destructive" loading={busy}>
                  Revoke certificate
                </Button>
              </div>
            </form>
          ) : (
            <>
              <p className={cm.muted}>Revoking marks it invalid on the verification page straight away. The PDF they hold will no longer check out.</p>
              <Button variant="ghost" onClick={() => setRevoking(true)}>
                Revoke…
              </Button>
            </>
          )
        ) : (
          <>
            <p className={cm.muted}>Reinstating makes it valid again on the verification page.</p>
            <Button variant="secondary" loading={busy} onClick={() => act(() => adminAcademyApi.reinstate(cert.id), `${cert.certNo} reinstated`)}>
              Reinstate
            </Button>
          </>
        )}
      </section>
    </div>
  );
}

export default function CertificatesAdminPage() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const debouncedQ = useDebounced(q);
  const [issuing, setIssuing] = useState(false);
  const [open, setOpen] = useState(null);
  const page = Number(params.get('page') || 1);
  const sort = params.get('sort') || '-issuedAt';

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    v ? next.set(k, v) : next.delete(k);
    if (k !== 'page') next.delete('page');
    setParams(next, { replace: k === 'q' });
  };
  useEffect(() => {
    if ((params.get('q') || '') !== debouncedQ) setParam('q', debouncedQ);
  }, [debouncedQ]); // eslint-disable-line react-hooks/exhaustive-deps

  const query = useMemo(() => ({ page, limit: 25, sort, q: params.get('q') || undefined, status: params.get('status') || undefined }), [page, sort, params]);
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminCertificates(query), queryFn: () => adminAcademyApi.certificates(query), placeholderData: keepPreviousData });

  const columns = [
    { key: 'certNo', header: 'Number', sortable: true, cell: (c) => <code>{c.certNo}</code> },
    {
      key: 'name',
      header: 'Graduate',
      cell: (c) => (
        <span className={cm.stack}>
          <span className={cm.strong}>{c.name}</span>
          <span className={cm.mutedSmall}>
            {c.programme} · {c.cohort}
          </span>
        </span>
      ),
    },
    { key: 'grade', header: 'Grade', cell: (c) => c.grade },
    { key: 'issuedAt', header: 'Issued', sortable: true, cell: (c) => formatDate(c.issuedAt) },
    {
      key: 'status',
      header: 'Status',
      cell: (c) => (
        <span className={s.badgeRow}>
          {c.status === 'valid' ? <Badge tone="success" size="sm">Valid</Badge> : <Badge tone="outline" size="sm">Revoked</Badge>}
          {c.manual && <Badge size="sm">By hand</Badge>}
        </span>
      ),
    },
  ];

  return (
    <div className={cm.page}>
      <Seo title="Certificates" noindex />
      <header className={cm.head}>
        <div>
          <p className={cm.eyebrow}>Academy</p>
          <h1 className={cm.title}>Certificates</h1>
          <p className={cm.muted}>Issued automatically when a student meets every rule. Each has a public page employers can check.</p>
        </div>
        <Button variant="secondary" iconLeft={<Plus size={16} />} onClick={() => setIssuing(true)}>
          Issue by hand
        </Button>
      </header>
      <div className={cm.filters}>
        <Input aria-label="Search certificates" placeholder="Number, name or programme" prefix={<Search size={16} />} type="search" value={q} onChange={(e) => setQ(e.target.value)} className={cm.searchField} />
        <Select
          aria-label="Status"
          placeholder="Valid and revoked"
          value={params.get('status') || ''}
          onChange={(e) => setParam('status', e.target.value)}
          options={[
            { value: 'valid', label: 'Valid' },
            { value: 'revoked', label: 'Revoked' },
          ]}
        />
      </div>
      {isError ? (
        <EmptyState title="We couldn’t load certificates" action={<Button onClick={() => refetch()}>Try again</Button>} />
      ) : (
        <Table
          caption="Certificates"
          columns={columns}
          rows={data?.data || []}
          loading={isLoading}
          sort={{ key: sort.replace(/^-/, ''), dir: sort.startsWith('-') ? 'desc' : 'asc' }}
          onSortChange={({ key, dir }) => setParam('sort', dir === 'desc' ? `-${key}` : key)}
          onRowClick={setOpen}
          storageKey="admin-certificates"
          empty={<EmptyState compact icon={<Award />} title="No certificates match" />}
          pagination={data && { ...data.meta, onPageChange: (p) => setParam('page', String(p)) }}
        />
      )}
      <Drawer open={!!open} onClose={() => setOpen(null)} title={open ? `${open.certNo} · ${open.name}` : ''} width={480}>
        {open && <CertificatePanel key={`${open.id}-${open.status}`} cert={open} onChanged={setOpen} />}
      </Drawer>
      <IssueModal
        open={issuing}
        onClose={() => setIssuing(false)}
        onIssued={(cert) => {
          setIssuing(false);
          setOpen(cert);
        }}
      />
    </div>
  );
}
