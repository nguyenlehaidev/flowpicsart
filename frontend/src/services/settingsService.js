import apiClient from '../api/client';

export const settingsService = {
  async get() {
    const { data } = await apiClient.get('/settings');
    return data;
  },
  async update(payload) {
    const { data } = await apiClient.put('/settings', payload);
    return data;
  },
  async testImap() {
    const { data } = await apiClient.post('/settings/test-imap');
    return data;
  },
  async testCli() {
    const { data } = await apiClient.post('/settings/test-cli');
    return data;
  },
};
