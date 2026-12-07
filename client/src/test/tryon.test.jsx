import { describe, test, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CompareSlider } from '@/components/tryon/CompareSlider';
import { useTryOn } from '@/stores/tryOnStore';

describe('CompareSlider', () => {
  test('is a keyboard-operable slider', () => {
    render(<CompareSlider before="/a.jpg" after="/b.jpg" />);
    const slider = screen.getByRole('slider', { name: /compare/i });
    expect(slider).toHaveAttribute('aria-valuenow', '50');
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(slider).toHaveAttribute('aria-valuenow', '54');
    fireEvent.keyDown(slider, { key: 'Home' });
    expect(slider).toHaveAttribute('aria-valuenow', '0');
    fireEvent.keyDown(slider, { key: 'End' });
    expect(slider).toHaveAttribute('aria-valuenow', '100');
    expect(screen.getByAltText(/AI preview/i)).toBeInTheDocument();
  });
});

describe('try-on store', () => {
  beforeEach(() => useTryOn.getState().reset());

  test('opening from a style card pre-selects the garment and starts at the photo step', () => {
    useTryOn.getState().openStudio({ styleSlug: 'kano-babban-riga', fabricId: 'f1' });
    const st = useTryOn.getState();
    expect(st).toMatchObject({ isOpen: true, styleSlug: 'kano-babban-riga', fabricId: 'f1', step: 'photo' });
  });

  test('with a photo already chosen, it skips straight to the garment', () => {
    useTryOn.getState().setPhoto({ publicId: 'tryon/g_x/1', url: '/x.jpg' });
    useTryOn.getState().openStudio({ styleSlug: 'silk-abaya' });
    expect(useTryOn.getState().step).toBe('garment');
  });

  test('closing never drops a running job, and a finished job raises the ready pill', () => {
    const job = { id: 'j1', status: 'processing' };
    useTryOn.getState().startJob(job, 'token');
    useTryOn.getState().close();
    expect(useTryOn.getState().jobId).toBe('j1');
    useTryOn.getState().updateJob({ ...job, status: 'succeeded' });
    expect(useTryOn.getState()).toMatchObject({ readyUnseen: true, job: { status: 'succeeded' } });
  });

  test('a new garment while a result is showing starts a fresh look with the same photo', () => {
    useTryOn.getState().setPhoto({ publicId: 'p', url: '/p.jpg' });
    useTryOn.getState().startJob({ id: 'j1', status: 'succeeded' }, 't');
    useTryOn.getState().openStudio({ styleSlug: 'another-style' });
    expect(useTryOn.getState()).toMatchObject({ jobId: null, job: null, step: 'garment', photo: { publicId: 'p' } });
  });

  test('only the essentials are persisted for refresh', () => {
    useTryOn.getState().startJob({ id: 'j9', status: 'processing' }, 'tok');
    const saved = JSON.parse(localStorage.getItem('nw-tryon')).state;
    expect(saved).toMatchObject({ jobId: 'j9', streamToken: 'tok' });
    expect(saved.isOpen).toBeUndefined();
    expect(saved.job).toBeUndefined();
  });
});
