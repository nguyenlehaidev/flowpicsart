import apiClient from '../api/client';
import type { CLIStatus, CliLoginStartResponse, PicsartAccount } from '../types';

export const onboardingService = {
  async startCliLogin(emailId: number): Promise<CliLoginStartResponse> {
    const { data } = await apiClient.post<CliLoginStartResponse>(`/picsart-accounts/cli-login/start/${emailId}`);
    return data;
  },
  async getCliLoginStatus(emailId: number): Promise<CLIStatus> {
    const { data } = await apiClient.get<CLIStatus>(`/picsart-accounts/cli-login/status/${emailId}`);
    return data;
  },
  async complete(emailId: number, payload: Record<string, unknown>): Promise<PicsartAccount> {
    const { data } = await apiClient.post<PicsartAccount>(`/picsart-accounts/complete-onboarding/${emailId}`, payload);
    return data;
  },
};
