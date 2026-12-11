import React, { useEffect } from 'react';
import { HashRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { FarmMindProvider, useFarmMind } from './context/FarmMindContext';
import LiveTranslator from './components/ui/LiveTranslator';
import Layout from './layouts/Layout';

import LandingPage from './pages/Landing/LandingPage';
import AuthPage from './pages/Auth/AuthPage';
import Onboarding from './pages/Onboarding';
import Dashboard from './pages/Dashboard/Dashboard';
import CropProfilePage from './pages/CropProfiles/CropProfilePage';
import MyCrop from './features/growth/MyCrop';
import DiseaseDetection from './features/diagnosis/DiseaseDetection';
import Prescription from './pages/Prescription';
import Weather from './features/weather/Weather';
import Experts from './pages/Community/Experts';
import BioKhaat from './pages/KnowledgeBase/BioKhaat';
import Varieties from './pages/Varieties';
import Market from './pages/Mandi/Market';
import Profile from './pages/Profile';
import Tasks from './pages/Tasks';
import History from './pages/History';
import CropDoctorChat from './pages/AIChat/CropDoctorChat';

const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
};

const ProtectedRoute = ({ children }) => {
  const { currentUser, isOnline } = useFarmMind();
  if (!isOnline) {
    return <Navigate to="/disease-detection" replace />;
  }
  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }
  return children;
};

const OfflineScanRoute = ({ children }) => {
  const { currentUser, isOnline } = useFarmMind();
  if (isOnline && !currentUser) {
    return <Navigate to="/login" replace />;
  }
  return children;
};

const RootEntry = () => {
  const { currentUser, isOnline } = useFarmMind();
  if (!isOnline) {
    return <Navigate to="/disease-detection" replace />;
  }
  if (currentUser) {
    return <Navigate to="/dashboard" replace />;
  }
  return <LandingPage />;
};

const GuestOnly = ({ children }) => {
  const { currentUser, isOnline } = useFarmMind();
  if (!isOnline) {
    return <Navigate to="/disease-detection" replace />;
  }
  if (currentUser) {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
};

const OnlineOnly = ({ children }) => {
  const { isOnline } = useFarmMind();
  if (!isOnline) {
    return <Navigate to="/disease-detection" replace />;
  }
  return children;
};

function App() {
  return (
    <FarmMindProvider>
      <LiveTranslator />
      <Router>
        <ScrollToTop />
        <Routes>
          <Route path="/" element={<Layout />}>
            <Route index element={<RootEntry />} />
            <Route path="register" element={<GuestOnly><AuthPage mode="register" /></GuestOnly>} />
            <Route path="login" element={<GuestOnly><AuthPage mode="login" /></GuestOnly>} />
            <Route path="onboarding" element={<OnlineOnly><Onboarding /></OnlineOnly>} />

            {/* Protected Core Farm & Crop Dashboard Flow */}
            <Route path="dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
            <Route path="crops/:cropId" element={<ProtectedRoute><CropProfilePage /></ProtectedRoute>} />
            <Route path="my-crop" element={<ProtectedRoute><MyCrop /></ProtectedRoute>} />
            <Route path="disease-detection" element={<OfflineScanRoute><DiseaseDetection /></OfflineScanRoute>} />
            <Route path="ai-doctor" element={<ProtectedRoute><CropDoctorChat /></ProtectedRoute>} />
            <Route path="prescription" element={<ProtectedRoute><Prescription /></ProtectedRoute>} />
            <Route path="weather" element={<ProtectedRoute><Weather /></ProtectedRoute>} />

            {/* Protected Separate Feature Tabs */}
            <Route path="agro-shops" element={<ProtectedRoute><Experts initialTab="shops" /></ProtectedRoute>} />
            <Route path="community" element={<ProtectedRoute><Experts initialTab="community" /></ProtectedRoute>} />
            <Route path="experts" element={<ProtectedRoute><Experts initialTab="experts" /></ProtectedRoute>} />
            <Route path="mandi" element={<ProtectedRoute><Market /></ProtectedRoute>} />
            <Route path="market" element={<ProtectedRoute><Market /></ProtectedRoute>} />
            <Route path="knowledge-base" element={<ProtectedRoute><BioKhaat /></ProtectedRoute>} />
            <Route path="bio-khaat" element={<ProtectedRoute><BioKhaat /></ProtectedRoute>} />
            <Route path="varieties" element={<ProtectedRoute><Varieties /></ProtectedRoute>} />
            <Route path="profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
            <Route path="tasks" element={<ProtectedRoute><Tasks /></ProtectedRoute>} />
            <Route path="history" element={<ProtectedRoute><History /></ProtectedRoute>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </Router>
    </FarmMindProvider>
  );
}

export default App;
