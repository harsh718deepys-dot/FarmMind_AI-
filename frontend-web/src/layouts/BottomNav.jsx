import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { LayoutDashboard, MapPin, MessageSquare, TrendingUp, User } from 'lucide-react';
import { useFarmMind } from '../context/FarmMindContext';

const BottomNav = () => {
  const location = useLocation();
  const { t } = useFarmMind();

  if (['/', '/login', '/register', '/onboarding'].includes(location.pathname)) {
    return null;
  }

  const mobileNavLinks = [
    { name: t('dashboard'), path: '/dashboard', icon: <LayoutDashboard size={20} /> },
    { name: 'Shops', path: '/agro-shops', icon: <MapPin size={20} /> },
    { name: 'Chat', path: '/community', icon: <MessageSquare size={20} /> },
    { name: t('market'), path: '/mandi', icon: <TrendingUp size={20} /> },
    { name: 'Profile', path: '/profile', icon: <User size={20} /> },
  ];

  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 flex justify-around items-center h-16 z-40 pb-safe shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
      {mobileNavLinks.map((link) => (
        <NavLink
          key={link.path}
          to={link.path}
          className={({ isActive }) =>
            `flex flex-col items-center justify-center w-16 h-full transition-colors ${
              isActive ? 'text-light-primary font-semibold' : 'text-gray-500'
            }`
          }
        >
          {link.icon}
          <span className="text-[10px] mt-1 truncate max-w-[58px]">{link.name}</span>
        </NavLink>
      ))}
    </div>
  );
};

export default BottomNav;
