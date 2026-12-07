import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CalendarClock, CalendarPlus, MapPin, User } from 'lucide-react';
import { APPOINTMENT_STATUS_LABELS } from '@northwear/shared/constants';
import { appointmentsApi, qk } from '@/lib/endpoints';
import { appointmentIcs, downloadIcs } from '@/lib/ics';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Badge, Button, EmptyState, Modal, Skeleton } from '@/components/ui';
import s from './shop.module.scss';

const TONE = { confirmed: 'success', pending: 'gold', completed: 'neutral', cancelled: 'outline', no_show: 'outline' };

function Appointment({ a, upcoming, onCancel }) {
  return (
    <li className={s.appt}>
      <div className={s.apptDate} aria-hidden="true">
        <span>{new Intl.DateTimeFormat('en-NG', { month: 'short', timeZone: 'Africa/Lagos' }).format(new Date(a.start))}</span>
        <strong>{new Intl.DateTimeFormat('en-NG', { day: 'numeric', timeZone: 'Africa/Lagos' }).format(new Date(a.start))}</strong>
      </div>
      <div className={s.apptBody}>
        <h3 className={s.apptTitle}>
          {a.typeLabel} <Badge tone={TONE[a.status] || 'neutral'}>{APPOINTMENT_STATUS_LABELS[a.status] || a.status}</Badge>
        </h3>
        <p className={s.cardMeta}>{a.when}</p>
        <p className={s.cardMeta}>
          <MapPin size={13} aria-hidden="true" /> {a.type === 'home_visit' ? [a.address?.line1, a.address?.city].filter(Boolean).join(', ') : a.location}
        </p>
        {a.staff?.name && (
          <p className={s.cardMeta}>
            <User size={13} aria-hidden="true" /> With {a.staff.name}
          </p>
        )}
        {a.order && (
          <p className={s.cardMeta}>
            For order <PrefetchLink to={`/account/orders/${a.order.id}`}>{a.order.orderNo}</PrefetchLink>
          </p>
        )}
        {upcoming && (
          <div className={s.cardActions}>
            <Button size="sm" variant="secondary" iconLeft={<CalendarPlus size={14} />} onClick={() => downloadIcs(appointmentIcs(a))}>
              Add to calendar
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onCancel(a)}>
              Cancel
            </Button>
          </div>
        )}
      </div>
    </li>
  );
}

export default function AppointmentsPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: qk.myAppointments, queryFn: appointmentsApi.mine });
  const [confirm, setConfirm] = useState(null);
  const cancel = useMutation({
    mutationFn: (a) => appointmentsApi.cancel(a.id),
    onSuccess: (_r, a) => {
      setConfirm(null);
      qc.invalidateQueries({ queryKey: qk.myAppointments });
      if (a.order) qc.invalidateQueries({ queryKey: qk.order(a.order.id) });
      toast.success('Booking cancelled', { description: 'Book another time whenever suits you.' });
    },
    onError: (e) => toast.error(e.message),
  });
  const upcoming = data?.upcoming || [];
  const past = data?.past || [];

  return (
    <>
      <Seo title="Appointments" noindex />
      <header className={s.head}>
        <div>
          <p className={s.eyebrow}>Appointments</p>
          <h1 className={s.title}>Fittings and visits</h1>
          <p className={s.intro}>Consultations, measurements and fittings at the workshop, or a home visit in Kano.</p>
        </div>
        <Button iconLeft={<CalendarClock size={16} />} to="/book">
          Book a time
        </Button>
      </header>

      {isLoading ? (
        <Skeleton height={160} radius={12} />
      ) : !upcoming.length && !past.length ? (
        <EmptyState icon={<CalendarClock />} title="No appointments yet" description="Come in for a consultation or to be measured. It takes about half an hour, and the tea is on us." action={<Button to="/book">Book a time</Button>} />
      ) : (
        <>
          <h2 className={s.subTitle}>Coming up</h2>
          {upcoming.length ? (
            <ul className={s.appts}>
              {upcoming.map((a) => (
                <Appointment key={a.id} a={a} upcoming onCancel={setConfirm} />
              ))}
            </ul>
          ) : (
            <p className={s.intro}>Nothing booked. <PrefetchLink to="/book">Book a time</PrefetchLink></p>
          )}
          {past.length > 0 && (
            <>
              <h2 className={s.subTitle}>Earlier</h2>
              <ul className={s.appts}>
                {past.map((a) => (
                  <Appointment key={a.id} a={a} />
                ))}
              </ul>
            </>
          )}
        </>
      )}

      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title="Cancel this booking?"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              Keep it
            </Button>
            <Button variant="destructive" loading={cancel.isPending} onClick={() => cancel.mutate(confirm)}>
              Cancel booking
            </Button>
          </>
        }
      >
        {confirm && (
          <p>
            Your {confirm.typeLabel.toLowerCase()} on {confirm.when} will be released for someone else. You can book another time whenever you like.
          </p>
        )}
      </Modal>
    </>
  );
}
