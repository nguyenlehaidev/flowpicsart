export interface SelectOption {
  value: string;
  label: string;
}

export interface EmailProviderOption extends SelectOption {
  supports_inbox: boolean;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface MessageResponse {
  message: string;
}

export interface AdminUser {
  id: number;
  username: string;
  email: string;
  full_name?: string | null;
  role: string;
  is_active: boolean;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: AdminUser;
}

export interface EmailAccount {
  id: number;
  email_address: string;
  password: string;
  provider: string;
  provider_account_id?: string | null;
  status: string;
  recovery_email?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface EmailMessage {
  id?: string | null;
  from_address: string;
  subject: string;
  intro: string;
  text: string;
  html: string;
  otp_codes: string[];
  verification_links: string[];
  seen: boolean;
  created_at?: string | null;
}

export interface EmailInboxResponse {
  email_address: string;
  provider: string;
  messages: EmailMessage[];
}

export interface EmailBulkGenerateResponse {
  requested_count: number;
  created_count: number;
  created: EmailAccount[];
  errors: string[];
}

export interface PicsartAccount {
  id: number;
  email_account_id?: number | null;
  email_address?: string | null;
  picsart_username: string;
  cli_profile?: string | null;
  current_credits: number;
  total_credits_used: number;
  status: string;
  last_synced_at?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CLIStatus {
  mode: string;
  installed: boolean;
  binary: string;
  version?: string | null;
  authenticated: boolean;
  authenticated_user?: string | null;
  live_credits?: number | null;
  cli_profile?: string | null;
  install_hint?: string;
  message: string;
}

export interface CliLoginStartResponse {
  success: boolean;
  email_id: number;
  email_address: string;
  cli_profile: string;
  auth_url?: string | null;
  message: string;
}

export interface ApiKeyBalanceResponse {
  success: boolean;
  credits?: number | null;
  raw: Record<string, unknown>;
  synced_account?: PicsartAccount | null;
}

export interface CliRunResponse {
  success: boolean;
  action: string;
  cli_profile?: string | null;
  result: unknown;
  current_credits: number;
}

export interface CustomerCredit {
  id: number;
  customer_name: string;
  customer_contact: string;
  package_name: string;
  picsart_account_id?: number | null;
  picsart_username?: string | null;
  credits_granted: number;
  amount_paid: number;
  status: string;
  granted_at: string;
  expires_at?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface JobLog {
  id: number;
  job_type: string;
  status: string;
  target_ref?: string | null;
  message: string;
  detail_json?: string | null;
  triggered_by: string;
  started_at: string;
  finished_at?: string | null;
}

export interface RunPipelineResponse {
  status: string;
  email_account_id?: number | null;
  picsart_account_id?: number | null;
  customer_credit_id?: number | null;
  job_log_id: number;
  message: string;
}

export interface DashboardMetrics {
  total_emails: number;
  registered_emails: number;
  total_picsart_accounts: number;
  available_credits: number;
  total_customer_grants: number;
  total_credits_granted: number;
  total_jobs: number;
  failed_jobs: number;
}

export interface DashboardSummary {
  metrics: DashboardMetrics;
  cli_status: CLIStatus;
  recent_jobs: JobLog[];
}

export interface SystemSettings {
  database_type: string;
  picsart_cli_mode: string;
  picsart_cli_binary: string;
  picsart_default_email_domain: string;
  imap_host: string;
  imap_port: number;
  imap_username: string;
  has_imap_password: boolean;
}

export interface TestConnectionResponse {
  success: boolean;
  message: string;
  details?: Record<string, unknown>;
}

export interface AppMetadata {
  default_email_domain: string;
  imap_username: string;
  cli_mode: string;
  emails: {
    statuses: SelectOption[];
    providers: EmailProviderOption[];
    inbox_supported_providers: string[];
  };
  picsart: {
    statuses: SelectOption[];
    cli_actions: SelectOption[];
  };
  customer_credits: {
    statuses: SelectOption[];
  };
  job_logs: {
    statuses: SelectOption[];
    job_types: SelectOption[];
  };
}
