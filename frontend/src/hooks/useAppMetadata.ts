import { useCallback, useEffect, useState } from 'react';
import { metadataService } from '../services/metadataService';
import type { AppMetadata } from '../types';

const EMPTY_METADATA: AppMetadata = {
  default_email_domain: '',
  imap_username: '',
  cli_mode: '',
  emails: { statuses: [], providers: [], inbox_supported_providers: [] },
  picsart: { statuses: [], cli_actions: [] },
  customer_credits: { statuses: [] },
  job_logs: { statuses: [], job_types: [] },
};

export function useAppMetadata() {
  const [metadata, setMetadata] = useState<AppMetadata>(EMPTY_METADATA);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async (force = false) => {
    setLoading(true);
    try {
      const data = await metadataService.get({ force });
      setMetadata(data);
    } catch {
      // Keep empty safe structure if unauthenticated or offline
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh(false);
  }, [refresh]);

  return { metadata, loading, refresh };
}
