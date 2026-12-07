import React from 'react';
import { HashRouter as Router, Routes, Route } from 'react-router-dom';
import { FarmMindProvider } from './context/FarmMindContext';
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

function App() {
  return (
    <FarmMindProvider>
      <Router>
        <Routes>
          <Route path="/" element={<Layout />}>
            <Route index element={<LandingPage />} />
            <Route path="register" element={<AuthPage mode="register" />} />
            <Route path="login" element={<AuthPage mode="login" />} />
            <Route path="onboarding" element={<Onboarding />} />

            {/* Core Farm & Crop Dashboard Flow */}
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="crops/:cropId" element={<CropProfilePage />} />
            <Route path="my-crop" element={<MyCrop />} />
            <Route path="disease-detection" element={<DiseaseDetection />} />
            <Route path="prescription" element={<Prescription />} />
            <Route path="weather" element={<Weather />} />

            {/* Separate Feature Tabs */}
            <Route path="agro-shops" element={<Experts initialTab="shops" />} />
            <Route path="community" element={<Experts initialTab="community" />} />
            <Route path="experts" element={<Experts initialTab="experts" />} />
            <Route path="mandi" element={<Market />} />
            <Route path="market" element={<Market />} />
            <Route path="knowledge-base" element={<BioKhaat />} />
            <Route path="bio-khaat" element={<BioKhaat />} />
            <Route path="varieties" element={<Varieties />} />
            <Route path="profile" element={<Profile />} />
            <Route path="tasks" element={<Tasks />} />
            <Route path="history" element={<History />} />
          </Route>
        </Routes>
      </Router>
    </FarmMindProvider>
  );
}

export default App;
