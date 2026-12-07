import { describe, test, expect, vi, afterEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { formatSchedule, seatsText, cohortIcs } from '@/lib/academy';
import { buildIcs } from '@/lib/ics';
import { adminAcademyApi } from '@/lib/endpoints';
import { addDays, LinesField, waitingFor } from '@/pages/admin/academy/shared';
import { AttendanceSheet } from '@/pages/admin/academy/AttendanceSheet';

vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

afterEach(() => vi.restoreAllMocks());

describe('academy formatting', () => {
  test('class days that share hours are grouped, Monday first', () => {
    expect(
      formatSchedule([
        { day: 4, start: '14:00', end: '17:00' },
        { day: 2, start: '14:00', end: '17:00' },
        { day: 6, start: '10:00', end: '13:00' },
      ])
    ).toBe('Tue & Thu, 14:00–17:00 · Sat, 10:00–13:00');
  });

  test('seat wording is calm until seats are genuinely short', () => {
    expect(seatsText({ status: 'open', seatsLeft: 9, capacity: 12 })).toBe('9 of 12 seats left');
    expect(seatsText({ status: 'open', seatsLeft: 1, capacity: 12 })).toBe('Only 1 seat left');
    expect(seatsText({ status: 'full', seatsLeft: 0, capacity: 12 })).toBe('Full · waitlist open');
  });

  test('a cohort becomes weekly calendar events at Kano time', () => {
    // Starts Monday 11 Jan 2027; classes on Tuesdays and Thursdays, 14:00–17:00 Kano.
    const cohort = {
      id: 'c1',
      name: 'January 2027',
      startDate: '2027-01-11T00:00:00Z',
      endDate: '2027-03-07T00:00:00Z',
      location: 'North Wear Workshop, Kano',
      schedule: [
        { day: 2, start: '14:00', end: '17:00' },
        { day: 4, start: '14:00', end: '17:00' },
      ],
    };
    const events = cohortIcs(cohort, { title: 'Tailoring Foundations' });
    expect(events).toHaveLength(2);
    expect(events[0].start.toISOString()).toBe('2027-01-12T13:00:00.000Z'); // Tuesday 14:00 Kano
    expect(events[1].start.toISOString()).toBe('2027-01-14T13:00:00.000Z'); // Thursday
    const ics = buildIcs(events);
    expect(ics).toContain('RRULE:FREQ=WEEKLY;UNTIL=20270307T');
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  });

  test('day arithmetic and waiting time', () => {
    expect(addDays('2027-02-27', 3)).toBe('2027-03-02');
    const now = Date.parse('2027-01-10T12:00:00Z');
    expect(waitingFor('2027-01-10T08:00:00Z', now)).toBe('today');
    expect(waitingFor('2027-01-09T08:00:00Z', now)).toBe('yesterday');
    expect(waitingFor('2027-01-06T08:00:00Z', now)).toBe('4 days ago');
  });
});

describe('one-item-per-line field', () => {
  test('keeps blank lines while typing but hands the form a clean list', () => {
    const seen = [];
    function Harness() {
      const [value, setValue] = useState(['Shears']);
      return (
        <LinesField
          label="Kit"
          value={value}
          onChange={(v) => {
            seen.push(v);
            setValue(v);
          }}
        />
      );
    }
    render(<Harness />);
    const box = screen.getByLabelText('Kit');
    fireEvent.change(box, { target: { value: 'Shears\n' } });
    expect(box.value).toBe('Shears\n'); // the new line survives
    fireEvent.change(box, { target: { value: 'Shears\n  Tape measure \n\n' } });
    expect(seen.at(-1)).toEqual(['Shears', 'Tape measure']);
  });
});

describe('attendance register', () => {
  const cohort = {
    id: 'co1',
    name: 'Masterclass',
    startDate: '2026-01-01T00:00:00Z',
    endDate: '2030-01-01T00:00:00Z',
    schedule: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, start: '14:00', end: '17:00' })),
  };
  const sheet = (date, present = {}) => ({
    date,
    isClassDay: true,
    recorded: Object.keys(present).length > 0,
    students: [
      { enrollment: 'e1', name: 'Amina Bello', present: !!present.e1, method: present.e1 ? 'qr' : null, at: null },
      { enrollment: 'e2', name: 'Sadiq Lawal', present: !!present.e2, method: null, at: null },
    ],
  });

  const renderSheet = () =>
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <AttendanceSheet cohort={cohort} />
      </QueryClientProvider>
    );

  test('ticks are held locally, counted as unsaved, then saved as one sheet', async () => {
    vi.spyOn(adminAcademyApi, 'attendance').mockImplementation(async (_id, date) => sheet(date, { e1: true }));
    const save = vi.spyOn(adminAcademyApi, 'saveAttendance').mockImplementation(async (_id, body) => sheet(body.date, { e1: true, e2: true }));
    renderSheet();

    const sadiq = await screen.findByLabelText('Sadiq Lawal present');
    expect(screen.getByLabelText('Amina Bello present')).toBeChecked(); // scanned earlier
    expect(sadiq).not.toBeChecked();

    fireEvent.click(sadiq);
    expect(screen.getByText('1 unsaved')).toBeInTheDocument();
    expect(screen.getByText('Not saved yet')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Save register' }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    const body = save.mock.calls[0][1];
    expect(body.records).toEqual([
      { enrollment: 'e1', present: true },
      { enrollment: 'e2', present: true },
    ]);
    await waitFor(() => expect(screen.queryByText('1 unsaved')).not.toBeInTheDocument());
  });

  test('“Everyone’s here” ticks the whole class', async () => {
    vi.spyOn(adminAcademyApi, 'attendance').mockImplementation(async (_id, date) => sheet(date));
    renderSheet();
    await screen.findByLabelText('Sadiq Lawal present');
    fireEvent.click(screen.getByRole('button', { name: /Everyone’s here/ }));
    expect(screen.getByLabelText('Amina Bello present')).toBeChecked();
    expect(screen.getByLabelText('Sadiq Lawal present')).toBeChecked();
    expect(screen.getByText('2 unsaved')).toBeInTheDocument();
  });
});
