import apiClient from '../api/client';
import type { SystemSettings, TestConnectionResponse } from '../types';

export const settingsService = {
  async get(): Promise<SystemSettings> {
    const { data } = await apiClient.get<SystemSettings>('/settings');
    return data;
  },
  async update(payload: Record<string, unknown>): Promise<SystemSettings> {
    const { data } = await apiClient.put<SystemSettings>('/settings', payload);
    return data;
  },
  async testImap(): Promise<TestConnectionResponse> {
    const { data } = await apiClient.post<TestConnectionResponse>('/settings/test-imap');
    return data;
  },
  async testCli(): Promise<TestConnectionResponse> {
    const { data } = await apiClient.post<TestConnectionResponse>('/settings/test-cli');
    return data;
  },
};
