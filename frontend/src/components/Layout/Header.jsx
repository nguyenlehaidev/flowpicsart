import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import Swal from 'sweetalert2';
import { useAuth } from '../../context/AuthContext';

const PAGE_TITLES = {
  '/': 'Tổng quan hệ thống',
  '/emails': 'Quản lý Email & Tài khoản',
  '/picsart-accounts': 'Quản lý Tài khoản Picsart & Credit',
  '/customer-credits': 'Quản lý Khách hàng & Cấp Credit',
  '/job-logs': 'Lịch sử chạy tự động (Job Logs)',
  '/settings': 'Cấu hình hệ thống (IMAP / Picsart CLI)',
};

export default function Header() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const title = PAGE_TITLES[location.pathname] || 'FlowPicsart Admin';

  const handleLogout = async () => {
    const res = await Swal.fire({
      title: 'Đăng xuất?',
      text: 'Bạn có chắc muốn kết thúc phiên làm việc hiện tại?',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Đăng xuất',
      cancelButtonText: 'Ở lại',
      confirmButtonColor: '#4f46e5',
    });
    if (res.isConfirmed) {
      await logout();
      navigate('/login', { replace: true });
    }
  };

  const initials = (user?.full_name || user?.username || 'A')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="topbar">
      <h1 className="topbar-title">{title}</h1>
      <div className="topbar-right">
        <div className="user-pill">
          <div className="user-avatar">{initials}</div>
          <div>
            <div style={{ fontWeight: 600, lineHeight: 1.2 }}>{user?.full_name || user?.username}</div>
            <div style={{ fontSize: 11, color: '#64748b' }}>@{user?.username} • {user?.role}</div>
          </div>
        </div>
        <button type="button" className="btn btn-outline" onClick={handleLogout}>
          <LogOut size={15} />
          <span>Đăng xuất</span>
        </button>
      </div>
    </header>
  );
}
