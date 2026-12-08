import { describe, it, expect, vi } from 'vitest';
import { act } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { Dropzone } from './Dropzone';

// Server markup with a file already in the input, as when a user picks one before the island hydrates.
function serverRenderedWithFiles(files: File[]) {
  const container = document.createElement('div');
  container.innerHTML = renderToString(<Dropzone onDrop={() => {}} />);
  document.body.appendChild(container);
  const input = container.querySelector('input[type=file]') as HTMLInputElement;
  Object.defineProperty(input, 'files', { configurable: true, value: files });
  return container;
}

describe('Dropzone', () => {
  it('hands over a file picked before hydration', async () => {
    const file = new File(['x'], 'early.pdf', { type: 'application/pdf' });
    const container = serverRenderedWithFiles([file]);
    const onDrop = vi.fn();
    await act(async () => { hydrateRoot(container, <Dropzone onDrop={onDrop} />); });
    expect(onDrop).toHaveBeenCalledTimes(1);
    expect(onDrop.mock.calls[0][0]).toEqual([file]);
    container.remove();
  });

  it('does nothing on hydration when no file was picked', async () => {
    const container = serverRenderedWithFiles([]);
    const onDrop = vi.fn();
    await act(async () => { hydrateRoot(container, <Dropzone onDrop={onDrop} />); });
    expect(onDrop).not.toHaveBeenCalled();
    container.remove();
  });
});
