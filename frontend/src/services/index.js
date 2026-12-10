import apiClient from '../api/client';

export const authService = {
  async login(username, password) {
    const { data } = await apiClient.post('/auth/login', { username, password });
    return data;
  },
  async me() {
    const { data } = await apiClient.get('/auth/me');
    return data;
  },
  async logout() {
    const { data } = await apiClient.post('/auth/logout');
    return data;
  },
};

export const dashboardService = {
  async getSummary() {
    const { data } = await apiClient.get('/dashboard/summary');
    return data;
  },
};

export const emailService = {
  async list(params) {
    const { data } = await apiClient.get('/emails', { params });
    return data;
  },
  async get(id) {
    const { data } = await apiClient.get(`/emails/${id}`);
    return data;
  },
  async create(payload) {
    const { data } = await apiClient.post('/emails', payload);
    return data;
  },
  async generate(payload) {
    const { data } = await apiClient.post('/emails/generate', payload);
    return data;
  },
  async inbox(id) {
    const { data } = await apiClient.get(`/emails/${id}/inbox`);
    return data;
  },
  async update(id, payload) {
    const { data } = await apiClient.put(`/emails/${id}`, payload);
    return data;
  },
  async remove(id) {
    const { data } = await apiClient.delete(`/emails/${id}`);
    return data;
  },
};

export const picsartService = {
  async list(params) {
    const { data } = await apiClient.get('/picsart-accounts', { params });
    return data;
  },
  async get(id) {
    const { data } = await apiClient.get(`/picsart-accounts/${id}`);
    return data;
  },
  async create(payload) {
    const { data } = await apiClient.post('/picsart-accounts', payload);
    return data;
  },
  async registerFromEmail(emailId) {
    const { data } = await apiClient.post(`/picsart-accounts/register-from-email/${emailId}`);
    return data;
  },
  async completeOnboarding(emailId, payload) {
    const { data } = await apiClient.post(`/picsart-accounts/complete-onboarding/${emailId}`, payload);
    return data;
  },
  async syncCredits(id) {
    const { data } = await apiClient.post(`/picsart-accounts/${id}/sync-credits`);
    return data;
  },
  async cliStatus() {
    const { data } = await apiClient.get('/picsart-accounts/cli-status');
    return data;
  },
  async linkCliSession() {
    const { data } = await apiClient.post('/picsart-accounts/link-cli-session');
    return data;
  },
  async update(id, payload) {
    const { data } = await apiClient.put(`/picsart-accounts/${id}`, payload);
    return data;
  },
  async remove(id) {
    const { data } = await apiClient.delete(`/picsart-accounts/${id}`);
    return data;
  },
};

export const customerCreditService = {
  async list(params) {
    const { data } = await apiClient.get('/customer-credits', { params });
    return data;
  },
  async get(id) {
    const { data } = await apiClient.get(`/customer-credits/${id}`);
    return data;
  },
  async create(payload) {
    const { data } = await apiClient.post('/customer-credits', payload);
    return data;
  },
  async update(id, payload) {
    const { data } = await apiClient.put(`/customer-credits/${id}`, payload);
    return data;
  },
  async remove(id) {
    const { data } = await apiClient.delete(`/customer-credits/${id}`);
    return data;
  },
};

export const jobLogService = {
  async list(params) {
    const { data } = await apiClient.get('/job-logs', { params });
    return data;
  },
  async get(id) {
    const { data } = await apiClient.get(`/job-logs/${id}`);
    return data;
  },
  async create(payload) {
    const { data } = await apiClient.post('/job-logs', payload);
    return data;
  },
  async runPipeline(payload) {
    const { data } = await apiClient.post('/job-logs/run-pipeline', payload);
    return data;
  },
  async update(id, payload) {
    const { data } = await apiClient.put(`/job-logs/${id}`, payload);
    return data;
  },
  async remove(id) {
    const { data } = await apiClient.delete(`/job-logs/${id}`);
    return data;
  },
};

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
