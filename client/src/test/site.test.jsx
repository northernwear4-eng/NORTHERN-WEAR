import { describe, test, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { useForm } from 'react-hook-form';
import { Textarea } from '@/components/ui/Textarea';
import { Markdown, parseBlocks } from '@/components/content/Markdown';
import { GlobalSearch } from '@/components/layout/AdminDesk';
import { CreditPacks } from '@/components/tryon/CreditPacks';
import ContactPage from '@/pages/content/ContactPage';
import SettingsAdminPage from '@/pages/admin/site/SettingsAdminPage';
import { adminSiteApi, contentApi, creditsApi, deskApi } from '@/lib/endpoints';
import { useAuthStore } from '@/stores/authStore';
import { timeAgo } from '@/lib/format';
import { openLabel } from '@/lib/hours';

vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), message: vi.fn() }) }));

function Where() {
  const loc = useLocation();
  return <p data-testid="where">{loc.pathname + loc.search}</p>;
}

const wrap = (ui, path = '/') => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <HelmetProvider>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="*" element={ui} />
          </Routes>
          <Where />
        </MemoryRouter>
      </QueryClientProvider>
    </HelmetProvider>
  );
  return { client, view };
};

const SITE = {
  business: { name: 'North Wear', city: 'Kano', address: '14 Bompai Road, Nassarawa, Kano', phone: '+234 800 000 0000', whatsapp: '2348000000000', email: 'hello@northwear.ng', mapQuery: 'Bompai Road, Kano', social: {} },
  hours: [
    { day: 1, open: '09:00', close: '18:00' },
    { day: 6, open: '10:00', close: '16:00' },
  ],
  home: { announcement: { enabled: false, text: '' }, hero: [], sections: {} },
  tryOnCredits: { enabled: true },
};

beforeEach(() => {
  localStorage.clear();
  useAuthStore.setState({ user: null, accessToken: null, status: 'guest' });
});
afterEach(() => vi.restoreAllMocks());

describe('journal Markdown', () => {
  test('headings, lists, quotes and emphasis come out as real elements', () => {
    render(<Markdown>{'## The cloth\n\nA **heavy** cotton, *hand* finished.\n\n- one\n- two\n\n> Measure twice.'}</Markdown>);
    expect(screen.getByRole('heading', { level: 2, name: 'The cloth' })).toBeInTheDocument();
    expect(screen.getByText('heavy').tagName).toBe('STRONG');
    expect(screen.getByText('hand').tagName).toBe('EM');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('Measure twice.').closest('blockquote')).toBeInTheDocument();
  });

  test('nothing typed into a story can run: no raw HTML, no javascript: links', () => {
    const { container } = render(
      <MemoryRouter>
        <Markdown>{'<script>alert(1)</script>\n\n[click me](javascript:alert(1)) and [our styles](/collections)'}</Markdown>
      </MemoryRouter>
    );
    expect(container.querySelector('script')).toBeNull();
    expect(screen.getByText(/<script>alert\(1\)<\/script>/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'click me' })).toBeNull();
    expect(screen.getByText(/click me/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'our styles' })).toHaveAttribute('href', '/collections');
  });

  test('blocks split on blank lines', () => {
    expect(parseBlocks('## A\n\npara one\nstill one\n\n1. x\n2. y').map((b) => b.type)).toEqual(['h2', 'p', 'ol']);
  });
});

describe('text area counter', () => {
  function NoteForm({ onReady }) {
    const { register, reset } = useForm({ defaultValues: { note: 'Sallah orders' } });
    onReady(reset);
    return <Textarea label="Note" maxLength={140} {...register('note')} />;
  }

  test('counts text a form puts in, not only what is typed', async () => {
    let reset;
    render(<NoteForm onReady={(r) => (reset = r)} />);
    // Filled from the form's defaults, not typed: the count still has to be right.
    expect(screen.getByText('13 / 140')).toBeInTheDocument();
    // A reset after saving swaps the text in without an input event.
    act(() => reset({ note: 'Open on Sunday' }));
    expect(await screen.findByText('14 / 140')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'Hi' } });
    expect(screen.getByText('2 / 140')).toBeInTheDocument();
  });
});

describe('wording helpers', () => {
  test('time reads like speech', () => {
    const now = Date.UTC(2026, 11, 6, 12);
    expect(timeAgo(new Date(now - 10_000), now)).toBe('just now');
    expect(timeAgo(new Date(now - 5 * 60_000), now)).toBe('5 minutes ago');
    expect(timeAgo(new Date(now - 26 * 3_600_000), now)).toBe('yesterday');
    expect(timeAgo(new Date(now - 15 * 86_400_000), now)).toBe('2 weeks ago');
  });

  test('open / closed label follows Kano time', () => {
    // Monday 10:00 in Kano = 09:00 UTC
    expect(openLabel(SITE.hours, new Date(Date.UTC(2026, 11, 7, 9)))).toMatch(/^Open/);
    // Sunday: closed, opens Monday
    expect(openLabel(SITE.hours, new Date(Date.UTC(2026, 11, 6, 9)))).toMatch(/Monday|tomorrow/i);
  });
});

describe('contact page', () => {
  test('checks the form, sends it, and thanks the person by name', async () => {
    vi.spyOn(contentApi, 'site').mockResolvedValue(SITE);
    const send = vi.spyOn(contentApi, 'contact').mockResolvedValue({ received: true });
    wrap(<ContactPage />, '/contact?topic=academy');

    fireEvent.click(screen.getByRole('button', { name: /send message/i }));
    expect(await screen.findByText(/tell us a little more/i)).toBeInTheDocument();
    expect(send).not.toHaveBeenCalled();
    // The topic came from the link.
    expect(screen.getByLabelText(/what’s it about/i)).toHaveValue('academy');

    fireEvent.change(screen.getByLabelText(/your name/i), { target: { value: 'Aisha Bello' } });
    fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: 'aisha@example.com' } });
    fireEvent.change(screen.getByLabelText(/your message/i), { target: { value: 'When does the next pattern cutting cohort start?' } });
    fireEvent.click(screen.getByRole('button', { name: /send message/i }));

    expect(await screen.findByRole('heading', { name: 'Thank you, Aisha' })).toBeInTheDocument();
    expect(send.mock.calls[0][0]).toMatchObject({ name: 'Aisha Bello', email: 'aisha@example.com', topic: 'academy', website: '' });
    expect(send.mock.calls[0][0].phone).toBeUndefined();
  });
});

describe('admin settings', () => {
  const settings = {
    business: SITE.business,
    hours: SITE.hours,
    'tryon.quota': { guestPerDay: 2, userPerDay: 10 },
    'tryon.retentionDays': 30,
    'tryon.credits': { enabled: true, packs: [{ id: 'five', credits: 5, price: 1000 }] },
    'orders.depositPct': 50,
    'orders.delivery': { homeState: 'Kano', local: 2500, nationwide: 6500, freeOver: 350000 },
    academy: { directorName: 'Hauwa Abdullahi', directorTitle: 'Director' },
  };

  test('a bad number is caught before saving; a good one saves just that setting', async () => {
    vi.spyOn(adminSiteApi, 'settings').mockResolvedValue(settings);
    const save = vi.spyOn(adminSiteApi, 'saveSetting').mockImplementation(async (_k, value) => value);
    wrap(<SettingsAdminPage />, '/admin/settings?tab=tryon');

    const guests = await screen.findByLabelText('Without an account');
    const card = guests.closest('form');
    fireEvent.change(guests, { target: { value: '50' } });
    fireEvent.click(within(card).getByRole('button', { name: /save/i }));
    await waitFor(() => expect(within(card).getByText(/20|at most|less/i)).toBeInTheDocument());
    expect(save).not.toHaveBeenCalled();

    fireEvent.change(guests, { target: { value: '3' } });
    fireEvent.click(within(card).getByRole('button', { name: /save/i }));
    await waitFor(() => expect(save).toHaveBeenCalledWith('tryon.quota', { guestPerDay: 3, userPerDay: 10 }));
  });
});

describe('admin search', () => {
  beforeEach(() => {
    useAuthStore.setState({ user: { id: 'u1', name: 'Admin', roles: ['admin'] }, status: 'authenticated' });
  });

  test('finds across the desk, moves with the arrows and opens with Enter', async () => {
    const search = vi.spyOn(deskApi, 'search').mockResolvedValue({
      q: 'aisha',
      total: 3,
      groups: [
        { key: 'orders', label: 'Orders', items: [{ id: 'o1', title: 'NW-1042 · Aisha Bello', subtitle: 'Sewing · ₦85,000', to: '/admin/orders/o1' }] },
        {
          key: 'customers',
          label: 'Customers',
          items: [
            { id: 'c1', title: 'Aisha Bello', subtitle: 'aisha@example.com', to: '/admin/customers?open=c1' },
            { id: 'c2', title: 'Aisha Musa', subtitle: '0803…', to: '/admin/customers?open=c2' },
          ],
        },
      ],
    });
    wrap(<GlobalSearch />, '/admin');
    const box = screen.getByRole('combobox', { name: /search the desk/i });

    // One letter is too few to search.
    fireEvent.change(box, { target: { value: 'a' } });
    await act(() => new Promise((r) => setTimeout(r, 300)));
    expect(search).not.toHaveBeenCalled();

    fireEvent.change(box, { target: { value: 'aisha' } });
    const options = await screen.findAllByRole('option');
    expect(options).toHaveLength(3);
    expect(search).toHaveBeenCalledWith('aisha', expect.anything());
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    expect(within(options[0]).getByText('Aisha').tagName).toBe('MARK');

    fireEvent.keyDown(box, { key: 'ArrowDown' });
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    expect(screen.getAllByRole('option')[2]).toHaveAttribute('aria-selected', 'true');
    expect(box).toHaveAttribute('aria-activedescendant', screen.getAllByRole('option')[2].id);

    fireEvent.keyDown(box, { key: 'Enter' });
    expect(screen.getByTestId('where')).toHaveTextContent('/admin/customers?open=c2');
    expect(box).toHaveValue('');
  });

  test('Ctrl+K jumps to the box', () => {
    wrap(<GlobalSearch />, '/admin');
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.getByRole('combobox')).toHaveFocus();
  });
});

describe('try-on packs', () => {
  test('shows each pack with its unit price and pays for the one chosen', async () => {
    useAuthStore.setState({ user: { id: 'u2', name: 'Musa', roles: ['customer'] }, status: 'authenticated' });
    vi.spyOn(creditsApi, 'packs').mockResolvedValue({
      enabled: true,
      balance: 0,
      packs: [
        { id: 'five', credits: 5, price: 1000, each: 200 },
        { id: 'fifteen', credits: 15, price: 2500, each: 167 },
        { id: 'forty', credits: 40, price: 5000, each: 125 },
      ],
    });
    const buy = vi.spyOn(creditsApi, 'buy').mockResolvedValue({ provider: 'mock', ref: 'NW-PAY-1', amount: 5000, email: 'm@example.com' });
    wrap(<CreditPacks />);

    const radios = await screen.findAllByRole('radio');
    expect(radios).toHaveLength(3);
    // The middle pack is picked to start with.
    expect(radios[1]).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('Save 38%')).toBeInTheDocument();

    fireEvent.click(radios[2]);
    fireEvent.click(screen.getByRole('button', { name: /pay ₦5,000/i }));
    await waitFor(() => expect(buy).toHaveBeenCalledWith('forty'));
    // Development: the test-payment sheet opens instead of Paystack.
    expect(await screen.findByRole('dialog', { name: /test payment/i })).toBeInTheDocument();
  });

  test('nothing shows when packs are switched off', async () => {
    vi.spyOn(creditsApi, 'packs').mockResolvedValue({ enabled: false, packs: [], balance: null });
    const { view } = wrap(<CreditPacks />);
    await waitFor(() => expect(creditsApi.packs).toHaveBeenCalled());
    expect(view.container.querySelector('[role="radiogroup"]')).toBeNull();
  });
});
