import { useCallback, useEffect, useRef, useState } from 'react';
import { useUi } from '@/i18n/shared';
import { setPageFiles } from '@/services/agent/page-files';

export interface DropzoneProps {
  onDrop: (files: File[]) => void | Promise<void>;
  accept?: string;
  multiple?: boolean;
  children?: React.ReactNode;
}

export function Dropzone({ onDrop, accept, multiple = true, children }: DropzoneProps) {
  const ui = useUi();
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  // Latest onDrop for the mount effect below, without re-running it when the prop changes.
  const onDropRef = useRef(onDrop);
  onDropRef.current = onDrop;

  // The input is server-rendered, so a file picked before this island hydrates (slow
  // network, cold load) lands in the input with no React handler to see the change
  // event. Picking the same file again then fires no change either, so the pick would
  // be lost for good. Hand over whatever the input already holds once we are live.
  useEffect(() => {
    const files = inputRef.current?.files;
    if (!files || files.length === 0) return;
    const list = Array.from(files);
    setPageFiles(list);
    void onDropRef.current(list);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files);
    setPageFiles(files);
    await onDrop(files);
  }, [onDrop]);

  const handleFileInput = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    setPageFiles(files);
    await onDrop(files);
  }, [onDrop]);

  return (
    // The whole area is a <label>, so clicking anywhere opens the file picker.
    <label
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`block cursor-pointer border-[3px] border-dashed p-8 text-center transition-all ${isDragging ? 'border-accent bg-accent/10 shadow-brutal' : 'border-border hover:shadow-brutal'}`}
    >
      <input ref={inputRef} type="file" id="file-input" accept={accept} multiple={multiple} onChange={handleFileInput} className="hidden" />
      {children || <p>{ui.dropzone}</p>}
    </label>
  );
}
