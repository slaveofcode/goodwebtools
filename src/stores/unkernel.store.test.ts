import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { isUnkernelEnabled, setUnkernelEnabled, useUnkernelEnabled } from './unkernel.store';

describe('unkernel store', () => {
  beforeEach(() => { setUnkernelEnabled(true); localStorage.clear(); });
  afterEach(() => { vi.restoreAllMocks(); });

  it('defaults to on when nothing is stored', () => {
    expect(isUnkernelEnabled()).toBe(true);
  });

  it('persists off and fires gwt:unkernel', () => {
    const fn = vi.fn();
    window.addEventListener('gwt:unkernel', fn);
    setUnkernelEnabled(false);
    window.removeEventListener('gwt:unkernel', fn);
    expect(isUnkernelEnabled()).toBe(false);
    expect(localStorage.getItem('gwt-unkernel')).toBe('0');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('is on when stored 1', () => {
    localStorage.setItem('gwt-unkernel', '1');
    expect(isUnkernelEnabled()).toBe(true);
  });

  it('returns true and does not throw when storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
    expect(isUnkernelEnabled()).toBe(true);
    const fn = vi.fn();
    window.addEventListener('gwt:unkernel', fn);
    expect(() => setUnkernelEnabled(false)).not.toThrow();
    window.removeEventListener('gwt:unkernel', fn);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(isUnkernelEnabled()).toBe(false);
  });

  it('useUnkernelEnabled follows changes made elsewhere', () => {
    const { result } = renderHook(() => useUnkernelEnabled());
    expect(result.current[0]).toBe(true);
    act(() => setUnkernelEnabled(false));
    expect(result.current[0]).toBe(false);
    act(() => result.current[1](true));
    expect(result.current[0]).toBe(true);
  });
});
