import React from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { Sprout, LayoutDashboard, MapPin, MessageSquare, TrendingUp, BookOpen, Users, User, RefreshCw, Check } from 'lucide-react';
import { useFarmMind } from '../context/FarmMindContext';

const Navbar = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { language, setLanguage, t, sync, syncNow } = useFarmMind();

  if (['/', '/login', '/register', '/onboarding'].includes(location.pathname)) {
    return null;
  }

  const navLinks = [
    { name: t('dashboard'), path: '/dashboard', icon: <LayoutDashboard size={17} /> },
    { name: 'Agro-Shops', path: '/agro-shops', icon: <MapPin size={17} /> },
    { name: 'Community', path: '/community', icon: <MessageSquare size={17} /> },
    { name: t('market'), path: '/mandi', icon: <TrendingUp size={17} /> },
    { name: 'Knowledge', path: '/knowledge-base', icon: <BookOpen size={17} /> },
    { name: 'Experts', path: '/experts', icon: <Users size={17} /> },
  ];

  return (
    <nav className="hidden md:flex bg-white shadow-sm border-b border-light-outline-variant/60 sticky top-0 z-40 h-16 w-full items-center justify-between px-4 lg:px-6">
      <div className="flex items-center gap-2 cursor-pointer" onClick={() => navigate('/dashboard')}>
        <div className="bg-light-primary text-white p-2 rounded-lg">
          <Sprout size={20} />
        </div>
        <span className="text-lg font-bold text-light-primary">{t('appTitle')}</span>
      </div>

      <div className="flex items-center space-x-1">
        {navLinks.map((link) => (
          <NavLink
            key={link.path}
            to={link.path}
            className={({ isActive }) =>
              `flex items-center gap-1.5 px-2.5 py-2 rounded-md text-xs lg:text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-light-secondary-container text-light-primary font-semibold'
                  : 'text-gray-600 hover:bg-gray-50 hover:text-light-primary'
              }`
            }
          >
            {link.icon}
            <span className="hidden xl:inline">{link.name}</span>
          </NavLink>
        ))}
      </div>

      <div className="flex items-center gap-2.5">
        <button
          onClick={syncNow}
          className={`flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-full border ${
            sync.pendingCount > 0 ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-light-secondary-container/60 text-light-primary border-light-outline-variant/60'
          }`}
        >
          {sync.isSyncing ? <RefreshCw size={13} className="animate-spin" /> : sync.pendingCount > 0 ? <RefreshCw size={13} /> : <Check size={13} />}
          <span>{sync.pendingCount > 0 ? `${t('syncNow')} (${sync.pendingCount})` : t('synced')}</span>
        </button>

        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          className="bg-light-surface border border-light-outline-variant text-xs font-semibold rounded-md px-2 py-1.5 outline-none"
        >
          <option value="en">English</option>
          <option value="hi">हिंदी</option>
          <option value="mr">मराठी</option>
        </select>

        <button
          onClick={() => navigate('/profile')}
          className="p-2 bg-light-secondary-container text-light-primary rounded-full hover:bg-light-primary hover:text-white transition-colors"
        >
          <User size={18} />
        </button>
      </div>
    </nav>
  );
};

export default Navbar;
