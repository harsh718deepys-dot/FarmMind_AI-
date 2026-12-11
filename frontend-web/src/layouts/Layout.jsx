import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import AppNavbar from './Navbar';
import BottomNav from './BottomNav';
import ChatbotFAB from './ChatbotFAB';
import SOSButton from './SOSButton';
import { useFarmMind } from '../context/FarmMindContext';

const Layout = () => {
  const location = useLocation();
  const { isOnline } = useFarmMind();
  const isPublicPage = ['/', '/login', '/register', '/onboarding'].includes(location.pathname);

  // When device is offline, restrict app strictly to the offline Crop Leaf Scanner
  if (!isOnline && location.pathname !== '/disease-detection') {
    return <Navigate to="/disease-detection" replace />;
  }

  return (
    <div className="min-vh-100 d-flex flex-column" style={{ backgroundColor: 'var(--fm-bg)', color: 'var(--fm-text)' }}>
      <AppNavbar />
      <main className={`flex-grow-1 ${isPublicPage ? '' : 'fm-page-wrap'}`}>
        <Outlet />
      </main>
      <BottomNav />
      {!isPublicPage && isOnline && (
        <>
          <ChatbotFAB />
          <SOSButton />
        </>
      )}
    </div>
  );
};

export default Layout;
