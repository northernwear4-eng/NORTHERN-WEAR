import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle, BadgeCheck, CalendarPlus, Clock, FileText, Mail, MapPin, Phone, UserCheck, XCircle } from 'lucide-react';
import { APPLICATION_STATUS_LABELS } from '@northwear/shared/constants';
import { adminCareersApi, careersApi, qk } from '@/lib/endpoints';
import { assetUrl } from '@/lib/api';
import { ago, shortDate } from '@/lib/careers';
import { firstName } from '@/lib/format';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Badge, Button, Drawer, EmptyState, Modal, Select, Skeleton, Textarea } from '@/components/ui';
import { Lightbox } from './Lightbox';
import { ScheduleModal } from './ScheduleModal';
import { PIPELINE_COLUMNS, STATUS_TONE, StarsInput, useCareersRefresh } from './shared';
import { useMoveApplication } from './useMoveApplication';
import a from '../admin.module.scss';
import s from './careersAdmin.module.scss';

const whenText = (d) => new Intl.DateTimeFormat('en-NG', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' }).format(new Date(d));

/** Everything about one applicant: their work, the team's notes, and what happens next. */
export function ApplicantDrawer({ id, onClose, onHire, notify }) {
  const { data: app, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminApplication(id), queryFn: () => adminCareersApi.application(id), enabled: !!id });
  return (
    <Drawer open={!!id} onClose={onClose} title={app?.name || 'Applicant'} width={720}>
      {isLoading && (
        <div className={s.drawerBody}>
          <Skeleton height={28} width="50%" />
          <Skeleton height={160} radius={12} />
          <Skeleton height={120} />
        </div>
      )}
      {isError && <EmptyState title="We couldn’t load this application" action={<Button onClick={() => refetch()}>Try again</Button>} />}
      {app && app.id === id && <Detail key={app.id} app={app} onHire={onHire} notify={notify} />}
    </Drawer>
  );
}

function Detail({ app, onHire, notify }) {
  const qc = useQueryClient();
  const refresh = useCareersRefresh();
  const move = useMoveApplication();
  const [photo, setPhoto] = useState(null);
  const [scheduling, setScheduling] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [rating, setRating] = useState(app.rating || 0);
  const [cvBusy, setCvBusy] = useState(false);
  const hired = app.status === 'hired';
  const name = firstName(app.details.name);

  const save = async (body) => {
    const detail = await adminCareersApi.update(app.id, body);
    qc.setQueryData(qk.adminApplication(app.id), detail);
    qc.invalidateQueries({ queryKey: ['admin', 'careers', 'board'] });
    return detail;
  };

  const rate = async (n) => {
    const before = rating;
    setRating(n);
    try {
      await save({ rating: n });
    } catch (err) {
      setRating(before);
      toast.error(err.message);
    }
  };

  const addNote = async (e) => {
    e.preventDefault();
    if (!note.trim()) return;
    setSavingNote(true);
    try {
      await save({ note: note.trim() });
      setNote('');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingNote(false);
    }
  };

  const moveTo = (status) => {
    if (!status || status === app.status) return;
    if (status === 'hired') return onHire(app);
    if (status === 'rejected') return setRejecting(true);
    move.mutate({ app, status, notify });
  };

  return (
    <div className={s.drawerBody}>
      <div className={s.appHead}>
        <div className={s.badgeRow}>
          <Badge tone={STATUS_TONE[app.status]}>{app.statusLabel}</Badge>
          {app.verifiedGraduate && (
            <Badge tone="success" icon={<BadgeCheck size={14} />}>
              Verified Graduate
            </Badge>
          )}
          {app.account?.isStaff && <Badge tone="gold">On the team</Badge>}
        </div>
        <p className={a.muted}>
          {app.job ? (
            <>
              For <PrefetchLink to={`/admin/applicants?job=${app.job.id}`}>{app.job.title}</PrefetchLink>
            </>
          ) : (
            'Talent pool'
          )}{' '}
          · applied {ago(app.submittedAt)}
        </p>
      </div>

      {!hired && (
        <div className={s.actionBar}>
          <Select label="Stage" value={app.status} onChange={(e) => moveTo(e.target.value)} className={s.stageSelect}>
            {PIPELINE_COLUMNS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </Select>
          <Button variant="secondary" iconLeft={<CalendarPlus size={16} />} onClick={() => setScheduling(true)}>
            Schedule
          </Button>
          <Button iconLeft={<UserCheck size={16} />} onClick={() => onHire(app)}>
            Mark hired
          </Button>
          {app.status !== 'rejected' && (
            <Button variant="ghost" iconLeft={<XCircle size={16} />} onClick={() => setRejecting(true)}>
              Not this time
            </Button>
          )}
        </div>
      )}
      {hired && (
        <p className={s.callout}>
          Hired. Their hours and skills are under <PrefetchLink to="/admin/staff">Staff</PrefetchLink>.
        </p>
      )}

      {app.certificate && <CertificatePanel c={app.certificate} />}

      <section className={s.panel} aria-labelledby="portfolio-h">
        <h3 id="portfolio-h" className={s.panelTitle}>
          Portfolio <span className={a.mutedSmall}>{app.portfolio.length} photos</span>
        </h3>
        <ul className={s.portfolio}>
          {app.portfolio.map((p, i) => (
            <li key={p.url}>
              <button type="button" onClick={() => setPhoto(i)} aria-label={`Open photo ${i + 1}${p.caption ? `: ${p.caption}` : ''}`}>
                <img src={assetUrl(p.url)} alt="" loading="lazy" />
              </button>
              {p.caption && <span className={s.caption}>{p.caption}</span>}
            </li>
          ))}
        </ul>
        {app.cv && (
          <Button
            variant="secondary"
            size="sm"
            iconLeft={<FileText size={15} />}
            loading={cvBusy}
            onClick={async () => {
              setCvBusy(true);
              try {
                await careersApi.cv(app.id, app.cv.name);
              } catch (err) {
                toast.error(err.message);
              } finally {
                setCvBusy(false);
              }
            }}
          >
            {app.cv.name}
          </Button>
        )}
      </section>

      <section className={s.panel} aria-labelledby="about-h">
        <h3 id="about-h" className={s.panelTitle}>
          About {name}
        </h3>
        <ul className={s.contact}>
          <li>
            <Mail size={14} aria-hidden="true" /> <a href={`mailto:${app.details.email}`}>{app.details.email}</a>
          </li>
          <li>
            <Phone size={14} aria-hidden="true" /> <a href={`tel:${app.details.phone}`}>{app.details.phone}</a>
          </li>
          {app.location && (
            <li>
              <MapPin size={14} aria-hidden="true" /> {app.location}
            </li>
          )}
          {app.yearsExperience != null && (
            <li>
              <Clock size={14} aria-hidden="true" /> {app.yearsExperience === 1 ? '1 year’s' : `${app.yearsExperience} years’`} experience
            </li>
          )}
        </ul>
        <blockquote className={s.cover}>{app.coverNote}</blockquote>
        {app.skills.length > 0 && (
          <ul className={s.skillChips} aria-label="Skills">
            {app.skills.map((k) => (
              <li key={k}>{k}</li>
            ))}
          </ul>
        )}
      </section>

      <section className={s.panel} aria-labelledby="team-h">
        <h3 id="team-h" className={s.panelTitle}>
          The team’s view
        </h3>
        <div className={s.ratingRow}>
          <span className={a.muted}>Your rating</span>
          <StarsInput value={rating} onChange={rate} />
        </div>
        <form onSubmit={addNote} className={s.noteForm}>
          <Textarea aria-label="Add a note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Only the team sees notes. e.g. “Clean collar work, slow on hems.”" maxLength={2000} />
          <Button type="submit" size="sm" variant="secondary" loading={savingNote} disabled={!note.trim()}>
            Add note
          </Button>
        </form>
        {app.notes.length > 0 && (
          <ul className={s.notes}>
            {app.notes.map((n) => (
              <li key={n.id}>
                <p>{n.text}</p>
                <span className={a.mutedSmall}>
                  {n.by} · {ago(n.at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {app.appointments.length > 0 && (
        <section className={s.panel} aria-labelledby="appts-h">
          <h3 id="appts-h" className={s.panelTitle}>
            Interviews and tests
          </h3>
          <ul className={s.apptList}>
            {app.appointments.map((x) => (
              <li key={x.id} data-past={new Date(x.end) < new Date() || undefined}>
                <strong>{x.typeLabel}</strong>
                <span>{whenText(x.start)}</span>
                {x.staff && <span className={a.mutedSmall}>With {x.staff.name}</span>}
                {x.status !== 'confirmed' && <Badge size="sm">{x.status}</Badge>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={s.panel} aria-labelledby="history-h">
        <h3 id="history-h" className={s.panelTitle}>
          History
        </h3>
        <ol className={s.history}>
          {[...app.history].reverse().map((h, i) => (
            <li key={`${h.status}-${h.at}-${i}`}>
              <strong>{h.label}</strong> <span className={a.mutedSmall}>{shortDate(h.at)}</span>
              <span className={a.mutedSmall}>
                {h.by || ''}
                {h.emailed ? ' · emailed' : ''}
              </span>
            </li>
          ))}
        </ol>
        {app.otherApplications.length > 0 && (
          <p className={a.muted}>
            Also applied for:{' '}
            {app.otherApplications.map((o, i) => (
              <span key={o.id}>
                {i > 0 && ', '}
                <PrefetchLink to={`/admin/applicants?applicant=${o.id}`}>{o.job}</PrefetchLink> ({o.statusLabel})
              </span>
            ))}
          </p>
        )}
      </section>

      <Lightbox photos={app.portfolio} index={photo} onIndex={setPhoto} onClose={() => setPhoto(null)} title={app.details.name} />
      <ScheduleModal
        app={scheduling ? app : null}
        onClose={() => setScheduling(false)}
        onDone={(detail) => {
          qc.setQueryData(qk.adminApplication(app.id), detail);
          refresh();
        }}
      />
      <Modal
        open={rejecting}
        onClose={() => setRejecting(false)}
        size="sm"
        title={`Not this time for ${name}?`}
        description={notify ? `They’ll get the “${APPLICATION_STATUS_LABELS.rejected}” email. Their portfolio stays on file.` : 'No email will be sent (emails are switched off on the board). Their portfolio stays on file.'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRejecting(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setRejecting(false);
                move.mutate({ app, status: 'rejected', notify });
              }}
            >
              {notify ? 'Send and move' : 'Move'}
            </Button>
          </>
        }
      />
    </div>
  );
}

function CertificatePanel({ c }) {
  return (
    <div className={s.certPanel} data-ok={c.verified || undefined}>
      {c.verified ? <BadgeCheck size={20} aria-hidden="true" /> : <AlertTriangle size={20} aria-hidden="true" />}
      <div>
        <p>
          <strong>{c.verified ? 'Verified Graduate' : 'Check this certificate'}</strong> · {c.certNo}
        </p>
        {c.programme && (
          <p className={a.muted}>
            {c.programme}
            {c.grade ? `, ${c.grade}` : ''}
            {c.name ? ` · issued to ${c.name}` : ''}
            {c.issuedAt ? ` · ${new Date(c.issuedAt).getFullYear()}` : ''}
          </p>
        )}
        {c.note && <p className={a.muted}>{c.note}</p>}
        <PrefetchLink to={`/verify/${encodeURIComponent(c.certNo)}`} target="_blank" rel="noreferrer">
          Open the public record
        </PrefetchLink>
      </div>
    </div>
  );
}
