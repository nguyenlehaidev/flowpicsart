import apiClient from '../api/client';
import type {
  AdminUser,
  ApiKeyBalanceResponse,
  CLIStatus,
  CliRunResponse,
  CustomerCredit,
  DashboardSummary,
  EmailAccount,
  EmailBulkGenerateResponse,
  EmailInboxResponse,
  JobLog,
  LoginResponse,
  MessageResponse,
  PaginatedResponse,
  PicsartAccount,
  RunPipelineResponse,
} from '../types';

export type QueryParams = Record<string, string | number | boolean | undefined | null>;
export type JsonPayload = Record<string, unknown>;

export const authService = {
  async login(username: string, password: string): Promise<LoginResponse> {
    const { data } = await apiClient.post<LoginResponse>('/auth/login', { username, password });
    return data;
  },
  async me(): Promise<AdminUser> {
    const { data } = await apiClient.get<AdminUser>('/auth/me');
    return data;
  },
  async logout(): Promise<MessageResponse> {
    const { data } = await apiClient.post<MessageResponse>('/auth/logout');
    return data;
  },
};

export const dashboardService = {
  async getSummary(): Promise<DashboardSummary> {
    const { data } = await apiClient.get<DashboardSummary>('/dashboard/summary');
    return data;
  },
};

export const emailService = {
  async list(params?: QueryParams): Promise<PaginatedResponse<EmailAccount>> {
    const { data } = await apiClient.get<PaginatedResponse<EmailAccount>>('/emails', { params });
    return data;
  },
  async get(id: number): Promise<EmailAccount> {
    const { data } = await apiClient.get<EmailAccount>(`/emails/${id}`);
    return data;
  },
  async create(payload: JsonPayload): Promise<EmailAccount> {
    const { data } = await apiClient.post<EmailAccount>('/emails', payload);
    return data;
  },
  async generate(payload: JsonPayload): Promise<EmailAccount> {
    const { data } = await apiClient.post<EmailAccount>('/emails/generate', payload);
    return data;
  },
  async generateBulk(payload: JsonPayload): Promise<EmailBulkGenerateResponse> {
    const { data } = await apiClient.post<EmailBulkGenerateResponse>('/emails/generate-bulk', payload);
    return data;
  },
  async inbox(id: number): Promise<EmailInboxResponse> {
    const { data } = await apiClient.get<EmailInboxResponse>(`/emails/${id}/inbox`);
    return data;
  },
  async update(id: number, payload: JsonPayload): Promise<EmailAccount> {
    const { data } = await apiClient.put<EmailAccount>(`/emails/${id}`, payload);
    return data;
  },
  async remove(id: number): Promise<MessageResponse> {
    const { data } = await apiClient.delete<MessageResponse>(`/emails/${id}`);
    return data;
  },
};

export const picsartService = {
  async list(params?: QueryParams): Promise<PaginatedResponse<PicsartAccount>> {
    const { data } = await apiClient.get<PaginatedResponse<PicsartAccount>>('/picsart-accounts', { params });
    return data;
  },
  async get(id: number): Promise<PicsartAccount> {
    const { data } = await apiClient.get<PicsartAccount>(`/picsart-accounts/${id}`);
    return data;
  },
  async create(payload: JsonPayload): Promise<PicsartAccount> {
    const { data } = await apiClient.post<PicsartAccount>('/picsart-accounts', payload);
    return data;
  },
  async registerFromEmail(emailId: number): Promise<PicsartAccount> {
    const { data } = await apiClient.post<PicsartAccount>(`/picsart-accounts/register-from-email/${emailId}`);
    return data;
  },
  async completeOnboarding(emailId: number, payload: JsonPayload): Promise<PicsartAccount> {
    const { data } = await apiClient.post<PicsartAccount>(`/picsart-accounts/complete-onboarding/${emailId}`, payload);
    return data;
  },
  async syncCredits(id: number): Promise<PicsartAccount> {
    const { data } = await apiClient.post<PicsartAccount>(`/picsart-accounts/${id}/sync-credits`);
    return data;
  },
  async cliStatus(): Promise<CLIStatus> {
    const { data } = await apiClient.get<CLIStatus>('/picsart-accounts/cli-status');
    return data;
  },
  async linkCliSession(): Promise<PicsartAccount> {
    const { data } = await apiClient.post<PicsartAccount>('/picsart-accounts/link-cli-session');
    return data;
  },
  async checkApiKeyBalance(payload: JsonPayload): Promise<ApiKeyBalanceResponse> {
    const { data } = await apiClient.post<ApiKeyBalanceResponse>('/picsart-accounts/api-key/balance', payload);
    return data;
  },
  async runCliAction(id: number, payload: JsonPayload): Promise<CliRunResponse> {
    const { data } = await apiClient.post<CliRunResponse>(`/picsart-accounts/${id}/cli-run`, payload);
    return data;
  },
  async update(id: number, payload: JsonPayload): Promise<PicsartAccount> {
    const { data } = await apiClient.put<PicsartAccount>(`/picsart-accounts/${id}`, payload);
    return data;
  },
  async remove(id: number): Promise<MessageResponse> {
    const { data } = await apiClient.delete<MessageResponse>(`/picsart-accounts/${id}`);
    return data;
  },
};

export const customerCreditService = {
  async list(params?: QueryParams): Promise<PaginatedResponse<CustomerCredit>> {
    const { data } = await apiClient.get<PaginatedResponse<CustomerCredit>>('/customer-credits', { params });
    return data;
  },
  async get(id: number): Promise<CustomerCredit> {
    const { data } = await apiClient.get<CustomerCredit>(`/customer-credits/${id}`);
    return data;
  },
  async create(payload: JsonPayload): Promise<CustomerCredit> {
    const { data } = await apiClient.post<CustomerCredit>('/customer-credits', payload);
    return data;
  },
  async update(id: number, payload: JsonPayload): Promise<CustomerCredit> {
    const { data } = await apiClient.put<CustomerCredit>(`/customer-credits/${id}`, payload);
    return data;
  },
  async remove(id: number): Promise<MessageResponse> {
    const { data } = await apiClient.delete<MessageResponse>(`/customer-credits/${id}`);
    return data;
  },
};

export const jobLogService = {
  async list(params?: QueryParams): Promise<PaginatedResponse<JobLog>> {
    const { data } = await apiClient.get<PaginatedResponse<JobLog>>('/job-logs', { params });
    return data;
  },
  async get(id: number): Promise<JobLog> {
    const { data } = await apiClient.get<JobLog>(`/job-logs/${id}`);
    return data;
  },
  async create(payload: JsonPayload): Promise<JobLog> {
    const { data } = await apiClient.post<JobLog>('/job-logs', payload);
    return data;
  },
  async runPipeline(payload: JsonPayload): Promise<RunPipelineResponse> {
    const { data } = await apiClient.post<RunPipelineResponse>('/job-logs/run-pipeline', payload);
    return data;
  },
  async update(id: number, payload: JsonPayload): Promise<JobLog> {
    const { data } = await apiClient.put<JobLog>(`/job-logs/${id}`, payload);
    return data;
  },
  async remove(id: number): Promise<MessageResponse> {
    const { data } = await apiClient.delete<MessageResponse>(`/job-logs/${id}`);
    return data;
  },
};
