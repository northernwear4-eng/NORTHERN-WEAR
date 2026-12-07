import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, renderHook, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { computeOrderTotals } from '@northwear/shared/pricing';
import { convertValues, measurementWarnings, rangeError } from '@northwear/shared/measurements';
import { buildIcs } from '@/lib/ics';
import { usePersistentDraft } from '@/hooks/usePersistentDraft';
import { adminCommerceApi, qk } from '@/lib/endpoints';
import { OrdersBoard } from '@/pages/admin/orders/OrdersBoard';

describe('order totals (shared by checkout and server)', () => {
  const items = [
    { unitPrice: 85_000, qty: 1 },
    { unitPrice: 42_350, qty: 2 },
  ];
  test('deposit is rounded up to the nearest ₦100 and the balance makes up the rest', () => {
    const t = computeOrderTotals({ items, delivery: { method: 'pickup' }, paymentPlan: 'deposit', depositPct: 50 });
    expect(t.total).toBe(169_700);
    expect(t.dueNow).toBe(84_900);
    expect(t.dueNow + t.balance).toBe(t.total);
  });
  test('delivery is cheaper inside Kano and free over the threshold', () => {
    const rules = { homeState: 'Kano', local: 2500, nationwide: 6500, freeOver: 350_000 };
    expect(computeOrderTotals({ items, delivery: { method: 'delivery', address: { state: 'Kano' } }, deliveryRules: rules }).deliveryFee).toBe(2500);
    expect(computeOrderTotals({ items, delivery: { method: 'delivery', address: { state: 'Lagos' } }, deliveryRules: rules }).deliveryFee).toBe(6500);
    expect(computeOrderTotals({ items: [{ unitPrice: 400_000, qty: 1 }], delivery: { method: 'delivery', address: { state: 'Lagos' } }, deliveryRules: rules }).deliveryFee).toBe(0);
  });
});

describe('measurement checks', () => {
  test('values outside a human range are caught in the unit being typed', () => {
    expect(rangeError('chest', 300, 'cm')).toMatch(/cm/);
    expect(rangeError('chest', 40, 'in')).toBeNull();
  });
  test('switching unit converts and rounds sensibly', () => {
    expect(convertValues({ chest: 100, sleeve: 63.5 }, 'cm', 'in')).toEqual({ chest: 39.25, sleeve: 25 });
  });
  test('inches typed into a cm profile are spotted', () => {
    const w = measurementWarnings({ chest: 40, waist: 34, shoulder: 18, sleeve: 25 }, 'cm');
    expect(w.some((x) => x.field === 'unit')).toBe(true);
  });
});

describe('calendar file', () => {
  test('has the event, a reminder, and escapes commas', () => {
    const ics = buildIcs({ uid: 'a1', title: 'North Wear: Fitting', start: '2026-12-10T09:00:00Z', end: '2026-12-10T09:30:00Z', location: '14 Bompai Road, Kano' });
    expect(ics).toContain('DTSTART:20261210T090000Z');
    expect(ics).toContain('LOCATION:14 Bompai Road\\, Kano');
    expect(ics).toContain('BEGIN:VALARM');
    expect(ics.split('\r\n').length).toBeGreaterThan(10);
  });
});

describe('autosaved drafts', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  test('a guest’s half-finished form survives a refresh', () => {
    const first = renderHook(() => usePersistentDraft('checkout'));
    act(() => first.result.current.save({ step: 2, name: 'Aminu' }));
    act(() => vi.advanceTimersByTime(1000));
    first.unmount();

    const again = renderHook(() => usePersistentDraft('checkout'));
    expect(again.result.current.ready).toBe(true);
    expect(again.result.current.saved.data).toEqual({ step: 2, name: 'Aminu' });
    act(() => again.result.current.clear());
    expect(renderHook(() => usePersistentDraft('checkout')).result.current.saved).toBeNull();
  });
});

describe('orders board', () => {
  const rows = [
    { id: 'o1', orderNo: 'NW-10001', status: 'cutting', customer: 'Aisha Bello', items: ['Babban riga'], assignedStaff: [], balanceDue: 0, total: 1, awaitingMeasurements: false },
    { id: 'o2', orderNo: 'NW-10002', status: 'sewing', customer: 'Musa Danjuma', items: ['Kaftan'], assignedStaff: [], balanceDue: 0, total: 1, awaitingMeasurements: false },
  ];
  const setup = () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(qk.adminBoard, rows);
    const Board = () => {
      const data = client.getQueryData(qk.adminBoard);
      return <OrdersBoard rows={data} />;
    };
    const view = render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <Board />
        </MemoryRouter>
      </QueryClientProvider>
    );
    return { client, view };
  };
  const column = (name) => screen.getByRole('region', { name: new RegExp(`^${name},`) });

  afterEach(() => vi.restoreAllMocks());

  test('keyboard: pick up, move right, drop — the card moves straight away', async () => {
    const spy = vi.spyOn(adminCommerceApi, 'setStatus').mockResolvedValue({ id: 'o1', status: 'sewing' });
    const { client } = setup();
    const grip = screen.getByRole('button', { name: /Move NW-10001/ });
    fireEvent.keyDown(grip, { key: ' ' });
    fireEvent.keyDown(grip, { key: 'ArrowRight' });
    fireEvent.keyDown(grip, { key: ' ' });
    await waitFor(() => expect(spy).toHaveBeenCalledWith('o1', { status: 'sewing', note: undefined, notify: true }));
    expect(client.getQueryData(qk.adminBoard).find((r) => r.id === 'o1').status).toBe('sewing');
  });

  test('if the workshop rules refuse the move, the card goes back', async () => {
    vi.spyOn(adminCommerceApi, 'setStatus').mockRejectedValue(Object.assign(new Error('The balance must be paid first.'), { status: 409 }));
    const { client, view } = setup();
    const select = within(column('Cutting')).getByLabelText(/Move NW-10001 to/);
    fireEvent.change(select, { target: { value: 'delivered' } });
    await waitFor(() => expect(client.getQueryData(qk.adminBoard).find((r) => r.id === 'o1').status).toBe('cutting'));
    view.unmount();
  });
});
