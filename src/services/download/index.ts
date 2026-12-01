// src/services/download/index.ts
import { isTauri } from '../platform';
import type { DownloadService, BlobFile } from './types';
import { announce, announceDownload } from '@/services/agent/agent-status';

let instance: DownloadService | null = null;

async function getInstance(): Promise<DownloadService> {
  if (instance) return instance;

  if (isTauri()) {
    const { TauriDownloadService } = await import('./tauri');
    instance = new TauriDownloadService();
  } else {
    const { BrowserDownloadService } = await import('./browser');
    instance = new BrowserDownloadService();
  }

  return instance;
}

export const downloadService = {
  async download(blob: Blob, filename: string) {
    const service = await getInstance();
    const r = await service.download(blob, filename);
    announceDownload(blob, filename);
    return r;
  },

  async downloadZip(files: BlobFile[], zipName: string) {
    const service = await getInstance();
    const r = await service.downloadZip(files, zipName);
    announce('done', `Downloaded ${zipName} (${files.length} files)`, { filename: zipName, files: files.length });
    return r;
  },

  getCapabilities() {
    if (!instance) {
      return {
        nativeSaveDialog: false,
        zipSupport: false,
      };
    }
    return instance.getCapabilities();
  },
};

export * from './types';
