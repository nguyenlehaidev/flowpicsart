import apiClient from '../api/client';

export const onboardingService = {
  async startCliLogin(emailId) {
    const { data } = await apiClient.post(`/picsart-accounts/cli-login/start/${emailId}`);
    return data;
  },
  async getCliLoginStatus(emailId) {
    const { data } = await apiClient.get(`/picsart-accounts/cli-login/status/${emailId}`);
    return data;
  },
  async complete(emailId, payload) {
    const { data } = await apiClient.post(`/picsart-accounts/complete-onboarding/${emailId}`, payload);
    return data;
  },
};
