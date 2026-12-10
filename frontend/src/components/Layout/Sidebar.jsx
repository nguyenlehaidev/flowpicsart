import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity,
  CreditCard,
  LayoutDashboard,
  Mail,
  Settings,
  Sparkles,
  UserCheck,
} from 'lucide-react';

const MENU_ITEMS = [
  { to: '/', label: 'Tổng quan', icon: LayoutDashboard, end: true },
  { to: '/emails', label: 'Email & Tài khoản', icon: Mail },
  { to: '/picsart-accounts', label: 'Tài khoản Picsart & Credit', icon: Sparkles },
  { to: '/customer-credits', label: 'Khách hàng / Cấp Credit', icon: CreditCard },
  { to: '/job-logs', label: 'Lịch sử chạy (Job Logs)', icon: Activity },
  { to: '/settings', label: 'Cấu hình hệ thống', icon: Settings },
];

export default function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <div className="sidebar-logo-badge">
          <UserCheck size={20} />
        </div>
        <div>
          <div style={{ fontWeight: 700, fontSize: 16 }}>FlowPicsart</div>
          <div style={{ fontSize: 11.5, color: '#94a3b8' }}>Automation & Credits</div>
        </div>
      </div>

      <nav className="sidebar-nav">
        {MENU_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
          >
            <Icon size={18} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div>Picsart Gen-AI CLI Ready</div>
        <div style={{ marginTop: 4, opacity: 0.75 }}>v1.0.0 • FastAPI + React</div>
      </div>
    </aside>
  );
}
