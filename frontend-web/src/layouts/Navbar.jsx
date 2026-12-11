import React from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { Navbar, Nav, Container, Button, Form } from 'react-bootstrap';
import {
  LayoutDashboard, MapPin, MessageSquare, TrendingUp,
  BookOpen, Users, Bell, User, RefreshCw, Check, Bot, WifiOff
} from 'lucide-react';
import { useFarmMind } from '../context/FarmMindContext';
import SOSButton from './SOSButton';

const AppNavbar = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { language, setLanguage, t, sync, syncNow, isOnline } = useFarmMind();

  if (['/', '/login', '/register', '/onboarding'].includes(location.pathname)) {
    return null;
  }

  const navLinks = [
    { name: t('dashboard'), path: '/dashboard', icon: <LayoutDashboard size={16} /> },
    { name: 'AI Doctor', path: '/ai-doctor', icon: <Bot size={16} /> },
    { name: t('shopsShort'), path: '/agro-shops', icon: <MapPin size={16} /> },
    { name: t('chatShort'), path: '/community', icon: <MessageSquare size={16} /> },
    { name: t('market'), path: '/mandi', icon: <TrendingUp size={16} /> },
    { name: t('knowledgeBase'), path: '/knowledge-base', icon: <BookOpen size={16} /> },
    { name: t('experts'), path: '/experts', icon: <Users size={16} /> },
  ];

  return (
    <>
      {/* Compact Mobile Header Bar */}
      <div className="d-flex d-md-none sticky-top bg-white border-bottom shadow-sm px-3 py-2 align-items-center justify-content-between" style={{ zIndex: 1025 }}>
        <div
          onClick={() => navigate(isOnline ? '/dashboard' : '/disease-detection')}
          className="d-flex align-items-center gap-2 fw-bold"
          style={{ cursor: 'pointer', color: 'var(--fm-primary)' }}
        >
          <span
            className="rounded-3 d-inline-flex align-items-center justify-content-center border"
            style={{ width: 30, height: 30, backgroundColor: '#F8F7F1', borderColor: 'var(--fm-border)' }}
          >
            <img src="./logo.png" alt="FarmMind AI" style={{ width: 24, height: 24, objectFit: 'contain' }} />
          </span>
          <span className="fm-display small fw-bold">{t('appTitle')}</span>
        </div>

        <div className="d-flex align-items-center gap-1">
          {!isOnline ? (
            <span
              className="d-flex align-items-center gap-1 rounded-pill px-2 py-1 fw-semibold"
              style={{
                fontSize: 11,
                backgroundColor: '#FEF3C7',
                color: '#92400E',
              }}
            >
              <WifiOff size={11} />
              <span>Offline • Scan Only</span>
            </span>
          ) : (
            <Button
              size="sm"
              variant={sync.backendConnected ? 'success' : 'warning'}
              onClick={syncNow}
              className="d-flex align-items-center gap-1 rounded-pill px-2 py-1 fw-semibold border-0"
              style={{
                fontSize: 11,
                backgroundColor: sync.backendConnected ? 'var(--fm-lime)' : 'var(--fm-warning-bg)',
                color: sync.backendConnected ? 'var(--fm-dark)' : 'var(--fm-warning-text)',
              }}
            >
              {sync.isSyncing ? <RefreshCw size={11} /> : sync.backendConnected ? <Check size={11} /> : <RefreshCw size={11} />}
              <span>{sync.backendConnected ? t('synced') : `Offline (${sync.pendingCount + sync.failedCount})`}</span>
            </Button>
          )}
          <Form.Select
            size="sm"
            aria-label="Mobile Language"
            data-no-translate="true"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            style={{ width: 82, fontSize: 11 }}
          >
            <option value="en">EN</option>
            <option value="hi">हिंदी</option>
            <option value="mr">मराठी</option>
          </Form.Select>
          {isOnline && (
            <>
              <SOSButton inline />
              <Button
                size="sm"
                variant="light"
                aria-label="Profile"
                onClick={() => navigate('/profile')}
                className="rounded-circle p-1 border d-flex align-items-center justify-content-center"
                style={{ width: 28, height: 28, backgroundColor: '#EAF2DB', color: 'var(--fm-primary)' }}
              >
                <User size={14} />
              </Button>
            </>
          )}
        </div>
      </div>

      <Navbar expand="lg" sticky="top" className="bg-white border-bottom shadow-sm py-2 d-none d-md-flex">
      <Container fluid className="px-4">
        <Navbar.Brand
          onClick={() => navigate(isOnline ? '/dashboard' : '/disease-detection')}
          className="d-flex align-items-center gap-2 fw-bold"
          style={{ cursor: 'pointer', color: 'var(--fm-primary)' }}
        >
          <span
            className="rounded-3 d-inline-flex align-items-center justify-content-center border"
            style={{ width: 36, height: 36, backgroundColor: '#F8F7F1', borderColor: 'var(--fm-border)' }}
          >
            <img src="./logo.png" alt="FarmMind AI" style={{ width: 28, height: 28, objectFit: 'contain' }} />
          </span>
          <span className="fm-display fs-5">{t('appTitle')}</span>
        </Navbar.Brand>

        {isOnline ? (
          <Nav className="mx-auto gap-1">
            {navLinks.map((link) => (
              <NavLink
                key={link.path}
                to={link.path}
                className={({ isActive }) =>
                  `nav-link d-flex align-items-center gap-1.5 px-3 py-2 rounded-3 small fw-semibold ${
                    isActive ? 'fm-badge-fresh' : 'text-secondary'
                  }`
                }
              >
                {link.icon}
                <span>{link.name}</span>
              </NavLink>
            ))}
          </Nav>
        ) : (
          <div className="mx-auto">
            <span
              className="badge rounded-pill px-3 py-2 d-inline-flex align-items-center gap-2 fw-semibold"
              style={{ backgroundColor: '#FEF3C7', color: '#92400E', fontSize: 13 }}
            >
              <WifiOff size={15} />
              Offline Mode — Only Crop Disease Scanning Active
            </span>
          </div>
        )}

        <div className="d-flex align-items-center gap-2">
          {isOnline ? (
            <Button
              size="sm"
              variant={sync.backendConnected ? 'outline-success' : 'warning'}
              onClick={syncNow}
              title={sync.backendConnected ? `Last synced: ${sync.lastSynced}` : 'Local queue only — backend not connected'}
              className="d-flex align-items-center gap-1 rounded-pill px-3 fw-semibold"
            >
              {sync.isSyncing ? <RefreshCw size={13} /> : sync.backendConnected ? <Check size={13} /> : <RefreshCw size={13} />}
              <span>
                {sync.backendConnected
                  ? t('synced')
                  : `Local (${sync.pendingCount + sync.failedCount})`}
              </span>
            </Button>
          ) : (
            <span
              className="badge rounded-pill px-3 py-2 d-inline-flex align-items-center gap-1 fw-semibold"
              style={{ backgroundColor: '#FEF3C7', color: '#92400E' }}
            >
              <WifiOff size={13} /> Offline
            </span>
          )}

          <Form.Select
            size="sm"
            aria-label="Language"
            data-no-translate="true"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            style={{ width: 105 }}
          >
            <option value="en">English</option>
            <option value="hi">हिंदी</option>
            <option value="mr">मराठी</option>
          </Form.Select>

          {isOnline && (
            <>
              <Button
                size="sm"
                variant="light"
                aria-label="Notifications"
                onClick={() => navigate('/tasks')}
                className="rounded-circle p-2 border"
              >
                <Bell size={16} />
              </Button>

              <Button
                size="sm"
                variant="light"
                aria-label="Profile"
                onClick={() => navigate('/profile')}
                className="rounded-circle p-2 border"
                style={{ backgroundColor: '#EAF2DB', color: 'var(--fm-primary)' }}
              >
                <User size={16} />
              </Button>
            </>
          )}
        </div>
      </Container>
    </Navbar>
    </>
  );
};

export default AppNavbar;
