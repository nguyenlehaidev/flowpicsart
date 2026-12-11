import apiClient from '../api/client';
import type { AppMetadata } from '../types';

let cachedMetadata: AppMetadata | null = null;
let inflightPromise: Promise<AppMetadata> | null = null;

export const metadataService = {
  async get({ force = false }: { force?: boolean } = {}): Promise<AppMetadata> {
    if (!force && cachedMetadata) {
      return cachedMetadata;
    }
    if (!force && inflightPromise) {
      return inflightPromise;
    }
    inflightPromise = apiClient
      .get<AppMetadata>('/metadata')
      .then(({ data }) => {
        cachedMetadata = data;
        return data;
      })
      .finally(() => {
        inflightPromise = null;
      });
    return inflightPromise;
  },

  invalidate(): void {
    cachedMetadata = null;
  },
};
