import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getPageTitle } from '../../config/navigation';
import { confirmAction } from '../../utils/swal';

export default function Header() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const title = getPageTitle(location.pathname);

  const handleLogout = async () => {
    const ok = await confirmAction({
      title: 'Đăng xuất?',
      text: 'Bạn có chắc muốn kết thúc phiên làm việc hiện tại?',
      icon: 'question',
      confirmText: 'Đăng xuất',
      cancelText: 'Ở lại',
    });
    if (ok) {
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
            <div style={{ fontSize: 11, color: '#64748b' }}>
              @{user?.username} • {user?.role}
            </div>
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
