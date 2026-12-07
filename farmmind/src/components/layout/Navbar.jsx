import React from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { Sprout, LayoutDashboard, Stethoscope, CloudRain, Users, Droplets, List, User, RefreshCw, Check } from 'lucide-react';
import { useFarmMind } from '../../context/FarmMindContext';

const Navbar = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { language, setLanguage, t, sync, syncNow } = useFarmMind();

  if (location.pathname === '/' || location.pathname === '/onboarding') {
    return null;
  }

  const navLinks = [
    { name: t('dashboard'), path: '/dashboard', icon: <LayoutDashboard size={18} /> },
    { name: t('myCrop'), path: '/my-crop', icon: <Sprout size={18} /> },
    { name: t('scan'), path: '/disease-detection', icon: <Stethoscope size={18} /> },
    { name: t('weather'), path: '/weather', icon: <CloudRain size={18} /> },
    { name: t('experts'), path: '/experts', icon: <Users size={18} /> },
    { name: t('bioKhaat'), path: '/bio-khaat', icon: <Droplets size={18} /> },
    { name: t('varieties'), path: '/varieties', icon: <List size={18} /> },
    { name: t('market'), path: '/market', icon: <LayoutDashboard size={18} /> },
  ];

  return (
    <nav className="hidden md:flex bg-white shadow-sm border-b border-krishi-green-light sticky top-0 z-40 h-16 w-full items-center justify-between px-4 lg:px-6">
      <div className="flex items-center gap-2 cursor-pointer" onClick={() => navigate('/dashboard')}>
        <div className="bg-krishi-green text-white p-2 rounded-lg">
          <Sprout size={22} />
        </div>
        <span className="text-lg font-bold text-krishi-green-dark">{t('appTitle')}</span>
      </div>

      <div className="flex items-center space-x-1">
        {navLinks.map((link) => (
          <NavLink
            key={link.path}
            to={link.path}
            className={({ isActive }) =>
              `flex items-center gap-1.5 px-2.5 py-2 rounded-md text-xs lg:text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-krishi-green-light text-krishi-green-dark font-semibold'
                  : 'text-gray-600 hover:bg-gray-50 hover:text-krishi-green'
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
          title={`Last synced: ${sync.lastSynced}`}
          className={`flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-full border transition-colors ${
            sync.pendingCount > 0
              ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
              : 'bg-krishi-green-light/60 text-krishi-green-dark border-krishi-green-light'
          }`}
        >
          {sync.isSyncing ? (
            <RefreshCw size={13} className="animate-spin" />
          ) : sync.pendingCount > 0 ? (
            <RefreshCw size={13} />
          ) : (
            <Check size={13} />
          )}
          <span>{sync.pendingCount > 0 ? `${t('syncNow')} (${sync.pendingCount})` : t('synced')}</span>
        </button>

        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          className="bg-krishi-cream border border-krishi-green-light text-xs font-semibold rounded-md px-2 py-1.5 outline-none focus:border-krishi-green"
        >
          <option value="en">English</option>
          <option value="hi">हिंदी</option>
          <option value="mr">मराठी</option>
        </select>

        <button
          onClick={() => navigate('/profile')}
          className="p-2 bg-krishi-green-light text-krishi-green-dark rounded-full hover:bg-krishi-green hover:text-white transition-colors"
        >
          <User size={18} />
        </button>
      </div>
    </nav>
  );
};

export default Navbar;
