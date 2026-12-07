import { describe, test, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { closesText, jobPostingLd, statusLine } from '@/lib/careers';
import { adminCareersApi } from '@/lib/endpoints';
import { StarsInput } from '@/pages/admin/careers/shared';
import ApplyPage from '@/pages/careers/ApplyPage';
import PipelinePage from '@/pages/admin/careers/PipelinePage';
import { useState } from 'react';

vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), message: vi.fn() }) }));

const DAY = 86_400_000;
const wrap = (ui, path) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <HelmetProvider>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
      </QueryClientProvider>
    </HelmetProvider>
  );
  return { client, view };
};

// Drafts are written again on unmount, so clear before each test as well as after.
beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('careers wording', () => {
  test('deadlines read like a person would say them', () => {
    const now = Date.UTC(2026, 11, 6, 9);
    expect(closesText(null, now)).toBeNull();
    expect(closesText(new Date(now + 3 * 3_600_000), now)).toBe('Closes today');
    expect(closesText(new Date(now + DAY + 60_000), now)).toBe('Closes tomorrow');
    expect(closesText(new Date(now + 2 * DAY), now)).toBe('Closes in 2 days');
    expect(closesText(new Date(now + 5 * DAY), now)).toBe('Closes in 5 days');
    expect(closesText(new Date(now - DAY), now)).toBe('Closed');
  });

  test('a declined applicant hears it kindly, with their work kept on file', () => {
    expect(statusLine({ status: 'rejected' })).toMatch(/portfolio stays on file/);
    expect(statusLine({ status: 'practical_test' })).toMatch(/test at the bench/);
  });

  test('roles become JobPosting data for search engines', () => {
    const ld = jobPostingLd(
      { slug: 'hand-embroiderer', title: 'Hand Embroiderer', type: 'contract', location: 'Kano', summary: 'Chest panels.', responsibilities: ['Necklines'], requirements: [], skills: ['Hand embroidery'], postedAt: '2026-12-01', closesAt: '2027-01-15' },
      { origin: 'https://northwear.ng' }
    );
    expect(ld).toMatchObject({ '@type': 'JobPosting', employmentType: 'CONTRACTOR', validThrough: '2027-01-15', url: 'https://northwear.ng/careers/hand-embroiderer', skills: 'Hand embroidery' });
    expect(ld.description).toContain('• Necklines');
  });
});

describe('rating stars', () => {
  test('click to rate, click again to clear, arrows to adjust', () => {
    const Harness = () => {
      const [v, setV] = useState(0);
      return (
        <>
          <StarsInput value={v} onChange={setV} />
          <output>{v}</output>
        </>
      );
    };
    render(<Harness />);
    fireEvent.click(screen.getByRole('radio', { name: '3 stars' }));
    expect(screen.getByText('3', { selector: 'output' })).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('radio', { name: '3 stars' }), { key: 'ArrowRight' });
    expect(screen.getByText('4', { selector: 'output' })).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: '4 stars' }));
    expect(screen.getByText('0', { selector: 'output' })).toBeTruthy();
  });
});

describe('application form', () => {
  const page = () => (
    <Routes>
      <Route path="/careers/apply/:jobSlug" element={<ApplyPage />} />
    </Routes>
  );

  test('survives a refresh: it reopens on the same step with everything filled in', async () => {
    localStorage.setItem(
      'nw-draft:apply:talent-pool',
      JSON.stringify({
        savedAt: Date.now(),
        data: {
          step: 2,
          details: { name: 'Hadiza Umar', email: 'hadiza@example.com', phone: '08062223344', location: 'Kano', yearsExperience: '6', coverNote: 'I do hand embroidery from home: chest panels, necklines and caps.' },
          photos: [1, 2, 3].map((n) => ({ publicId: `careers/g_x/p${n}`, url: `/api/v1/media/careers/g_x/p${n}.jpg`, caption: n === 1 ? 'Chest panel' : '' })),
          skills: ['Embroidery'],
          certNo: '',
          cv: { publicId: 'careers-cv/g_x/cv', name: 'Hadiza CV.pdf' },
        },
      })
    );
    wrap(page(), '/careers/apply/talent-pool');
    expect(await screen.findByRole('heading', { name: 'Check and send' })).toBeTruthy();
    expect(screen.getByText(/Hadiza Umar, Kano/)).toBeTruthy();
    expect(screen.getByRole('list', { name: '3 photos' })).toBeTruthy();
    expect(screen.getByText('Hadiza CV.pdf')).toBeTruthy();
    // Back to step 2: the photos are still there, uploaded.
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByRole('heading', { name: 'Your work' })).toBeTruthy();
    expect(screen.getByText('3 / 10')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Embroidery' }).checked).toBe(true);
  });

  test('says what’s missing in plain words, and an empty “years” box isn’t taken as 0', async () => {
    wrap(page(), '/careers/apply/talent-pool');
    await screen.findByRole('heading', { name: 'About you' });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Which town or city are you in?')).toBeTruthy();
    expect(screen.getByText(/How many years\?/)).toBeTruthy();
    expect(screen.getByText(/Tell us a little more/)).toBeTruthy();
    // Nothing moves on until it's fixed.
    expect(screen.getByRole('heading', { name: 'About you' })).toBeTruthy();
  });
});

describe('recruitment board', () => {
  const card = (id, name, status, extra = {}) => ({ id, name, status, job: { id: 'j1', title: 'Master Tailor' }, rating: null, verifiedGraduate: false, flagged: false, yearsExperience: 5, photos: 4, thumb: null, submittedAt: new Date().toISOString(), movedAt: new Date().toISOString(), rank: 1, ...extra });

  beforeEach(() => {
    vi.spyOn(adminCareersApi, 'jobs').mockResolvedValue({ jobs: [{ id: 'j1', title: 'Master Tailor', open: true }], talentPool: { total: 0, active: 0, new: 0 } });
    vi.spyOn(adminCareersApi, 'board').mockResolvedValue([card('a1', 'Kabiru Sule', 'applied'), card('a2', 'Amina Yusuf', 'offer', { verifiedGraduate: true })]);
  });

  const column = (name) => screen.getByRole('region', { name: new RegExp(`^${name},`) });

  test('moving a card is instant and emails them by default', async () => {
    const move = vi.spyOn(adminCareersApi, 'move').mockResolvedValue({ id: 'a1', status: 'shortlisted', history: [{ status: 'shortlisted', emailed: true }] });
    wrap(<PipelinePage />, '/admin/applicants');
    await screen.findByText('Kabiru Sule');
    expect(within(column('Offer')).getByLabelText('Verified Graduate')).toBeTruthy();
    fireEvent.change(within(column('Applied')).getByLabelText('Move Kabiru Sule to'), { target: { value: 'shortlisted' } });
    // It jumps columns before the server has answered.
    await waitFor(() => expect(within(column('Shortlisted')).getByText('Kabiru Sule')).toBeTruthy());
    await waitFor(() => expect(move).toHaveBeenCalledWith('a1', { status: 'shortlisted', notify: true }));
  });

  test('dropping on Hired asks first, because it sets up a staff account', async () => {
    const move = vi.spyOn(adminCareersApi, 'move');
    vi.spyOn(adminCareersApi, 'application').mockResolvedValue({ id: 'a2', name: 'Amina Yusuf', job: { title: 'Apprentice Tailor (2027 Intake)' }, skills: ['Machine sewing'] });
    const hire = vi.spyOn(adminCareersApi, 'hire').mockResolvedValue({ id: 'a2', status: 'hired', staffId: 's1' });
    wrap(<PipelinePage />, '/admin/applicants');
    await screen.findByText('Amina Yusuf');
    fireEvent.change(within(column('Offer')).getByLabelText('Move Amina Yusuf to'), { target: { value: 'hired' } });
    const dialog = await screen.findByRole('dialog', { name: 'Hire Amina Yusuf' });
    expect(move).not.toHaveBeenCalled();
    await waitFor(() => expect(within(dialog).getByLabelText(/Job title/).value).toBe('Apprentice Tailor'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Mark hired' }));
    await waitFor(() => expect(hire).toHaveBeenCalledWith('a2', { title: 'Apprentice Tailor', skills: ['Machine sewing'] }));
  });

  test('if the server refuses a move, the card goes back', async () => {
    const move = vi.spyOn(adminCareersApi, 'move').mockRejectedValue(Object.assign(new Error('Not allowed.'), { status: 400 }));
    wrap(<PipelinePage />, '/admin/applicants');
    await screen.findByText('Kabiru Sule');
    fireEvent.change(within(column('Applied')).getByLabelText('Move Kabiru Sule to'), { target: { value: 'interview' } });
    await waitFor(() => expect(move).toHaveBeenCalled());
    await waitFor(() => expect(within(column('Applied')).getByText('Kabiru Sule')).toBeTruthy());
    expect(within(column('Interview')).queryByText('Kabiru Sule')).toBeNull();
  });
});
