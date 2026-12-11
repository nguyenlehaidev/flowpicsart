import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import {
  Activity,
  CreditCard,
  LayoutDashboard,
  Mail,
  Settings,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';

export interface AdminRouteConfig {
  path: string;
  index?: boolean;
  end?: boolean;
  label: string;
  title: string;
  icon: LucideIcon;
  component: LazyExoticComponent<ComponentType>;
  showInMenu?: boolean;
}

export const ADMIN_ROUTES: AdminRouteConfig[] = [
  {
    path: '/',
    index: true,
    end: true,
    label: 'Tổng quan',
    title: 'Tổng quan hệ thống',
    icon: LayoutDashboard,
    component: lazy(() => import('../pages/DashboardPage')),
    showInMenu: true,
  },
  {
    path: '/emails',
    label: 'Email & Tài khoản',
    title: 'Quản lý Email & Tài khoản',
    icon: Mail,
    component: lazy(() => import('../pages/EmailsPage')),
    showInMenu: true,
  },
  {
    path: '/picsart-accounts',
    label: 'Tài khoản Picsart & Credit',
    title: 'Quản lý Tài khoản Picsart & Credit',
    icon: Sparkles,
    component: lazy(() => import('../pages/PicsartAccountsPage')),
    showInMenu: true,
  },
  {
    path: '/customer-credits',
    label: 'Khách hàng / Cấp Credit',
    title: 'Quản lý Khách hàng & Cấp Credit',
    icon: CreditCard,
    component: lazy(() => import('../pages/CustomerCreditsPage')),
    showInMenu: true,
  },
  {
    path: '/job-logs',
    label: 'Lịch sử chạy (Job Logs)',
    title: 'Lịch sử chạy tự động (Job Logs)',
    icon: Activity,
    component: lazy(() => import('../pages/JobLogsPage')),
    showInMenu: true,
  },
  {
    path: '/settings',
    label: 'Cấu hình hệ thống',
    title: 'Cấu hình hệ thống (IMAP / Picsart CLI)',
    icon: Settings,
    component: lazy(() => import('../pages/SettingsPage')),
    showInMenu: true,
  },
];

export const MENU_ITEMS = ADMIN_ROUTES.filter((item) => item.showInMenu !== false);

export function getPageTitle(pathname: string, fallback = 'FlowPicsart Admin'): string {
  const matched = ADMIN_ROUTES.find((route) => route.path === pathname);
  return matched ? matched.title : fallback;
}
