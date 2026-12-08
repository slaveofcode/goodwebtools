import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';

const support = vi.fn();
vi.mock('@/services/unkernel/engine', () => ({ unkernelSupport: () => support() }));
vi.mock('@/services/unkernel/image', () => ({ FIRST_USE_MB: { zip: 3.4 } }));

import { UnkernelToggle } from './UnkernelToggle';
import { UnkernelInfo } from './UnkernelInfo';

describe('unkernel notices', () => {
  beforeEach(() => { localStorage.clear(); support.mockReset(); });

  it('toggle shows a labelled switch when supported', async () => {
    support.mockResolvedValue({ ok: true });
    render(<UnkernelToggle lang="id" toolId="zip" />);
    const sw = await screen.findByRole('switch', { name: 'Pakai mesin Linux (unkernel beta)' });
    expect((sw as HTMLInputElement).checked).toBe(true);
  });

  it('toggle renders nothing when unsupported', async () => {
    support.mockResolvedValue({ ok: false, reason: 'no wasm' });
    const { container } = render(<UnkernelToggle lang="en" toolId="zip" />);
    await act(async () => { await Promise.resolve(); });
    expect(container.textContent).toBe('');
  });

  it('info shows size, needs line and the reason', async () => {
    support.mockResolvedValue({ ok: false, reason: 'no SAB' });
    render(<UnkernelInfo lang="en" toolId="zip" needs="usb" />);
    expect(screen.getByText(/downloads about 3 MB/)).toBeTruthy();
    expect(screen.getByText(/WebUSB/)).toBeTruthy();
    expect(await screen.findByText(/no SAB/)).toBeTruthy();
    expect(screen.getByText(/Chrome or Edge 137\+, Firefox 153\+ and Safari 27\+/)).toBeTruthy();
  });

  it('info omits the size when unknown', async () => {
    support.mockResolvedValue({ ok: true });
    render(<UnkernelInfo lang="en" toolId="nope" />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByText(/undefined|downloads/)).toBeNull();
  });
});
