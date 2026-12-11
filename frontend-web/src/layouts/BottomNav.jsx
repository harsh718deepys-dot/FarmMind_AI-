import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Offcanvas, ListGroup, Form } from 'react-bootstrap';
import {
  Home, Sprout, Camera, TrendingUp, MoreHorizontal, CloudRain,
  MapPin, MessageSquare, Users, BookOpen, History, Bell, User, Globe, Bot, WifiOff
} from 'lucide-react';
import { useFarmMind } from '../context/FarmMindContext';

const BottomNav = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { t, language, setLanguage, isOnline } = useFarmMind();
  const [showMore, setShowMore] = useState(false);

  if (['/', '/login', '/register', '/onboarding'].includes(location.pathname)) {
    return null;
  }

  if (!isOnline) {
    return (
      <nav
        aria-label="Offline Crop Scanner Navigation"
        className="d-md-none fixed-bottom bg-white border-top d-flex justify-content-center align-items-center gap-3 py-2 px-3 shadow-sm"
        style={{ zIndex: 1030 }}
      >
        <span
          className="badge rounded-pill px-2 py-2 d-inline-flex align-items-center gap-1 fw-semibold"
          style={{ backgroundColor: '#FEF3C7', color: '#92400E', fontSize: 11 }}
        >
          <WifiOff size={12} /> Offline Mode
        </span>
        <button
          type="button"
          onClick={() => navigate('/disease-detection')}
          className="btn border-0 p-0 d-flex flex-column align-items-center"
          aria-label="Scan Leaf"
        >
          <span className="fm-scan-center-btn">
            <Camera size={24} />
          </span>
          <span style={{ fontSize: 10, color: 'var(--fm-dark)' }} className="fw-bold mt-1">
            Scan
          </span>
        </button>
        <span className="fw-bold" style={{ color: 'var(--fm-primary)', fontSize: 11 }}>
          Crop Scanner Only
        </span>
      </nav>
    );
  }

  const moreLinks = [
    { name: 'AI Crop Doctor & Daily Chats', path: '/ai-doctor', icon: <Bot size={18} /> },
    { name: 'Weather & Spray Advisory', path: '/weather', icon: <CloudRain size={18} /> },
    { name: t('shopsShort'), path: '/agro-shops', icon: <MapPin size={18} /> },
    { name: t('chatShort'), path: '/community', icon: <MessageSquare size={18} /> },
    { name: t('experts'), path: '/experts', icon: <Users size={18} /> },
    { name: t('knowledgeBase'), path: '/knowledge-base', icon: <BookOpen size={18} /> },
    { name: t('treatmentHistory'), path: '/history', icon: <History size={18} /> },
    { name: t('tasksReminders'), path: '/tasks', icon: <Bell size={18} /> },
    { name: t('varieties'), path: '/varieties', icon: <Sprout size={18} /> },
    { name: `${t('profileSettings')} & Sync`, path: '/profile', icon: <User size={18} /> },
  ];

  const handleMoreNav = (path) => {
    setShowMore(false);
    navigate(path);
  };

  return (
    <>
      <nav
        aria-label="Mobile Navigation"
        className="d-md-none fixed-bottom bg-white border-top d-flex justify-content-around align-items-center py-2 shadow-sm"
        style={{ zIndex: 1030 }}
      >
        <NavLink
          to="/dashboard"
          className={({ isActive }) =>
            `text-decoration-none d-flex flex-column align-items-center ${isActive ? 'fw-bold' : 'text-secondary'}`
          }
          style={({ isActive }) => ({ color: isActive ? 'var(--fm-primary)' : undefined, minWidth: 54 })}
        >
          <Home size={19} />
          <span style={{ fontSize: 11 }}>Home</span>
        </NavLink>

        <NavLink
          to="/my-crop"
          className={({ isActive }) =>
            `text-decoration-none d-flex flex-column align-items-center ${isActive ? 'fw-bold' : 'text-secondary'}`
          }
          style={({ isActive }) => ({ color: isActive ? 'var(--fm-primary)' : undefined, minWidth: 54 })}
        >
          <Sprout size={19} />
          <span style={{ fontSize: 11 }}>My Crops</span>
        </NavLink>

        <button
          type="button"
          onClick={() => navigate('/disease-detection')}
          className="btn border-0 p-0 d-flex flex-column align-items-center"
          aria-label="Scan Leaf"
        >
          <span className="fm-scan-center-btn">
            <Camera size={24} />
          </span>
          <span style={{ fontSize: 10, color: 'var(--fm-dark)' }} className="fw-bold mt-1">
            Scan
          </span>
        </button>

        <NavLink
          to="/mandi"
          className={({ isActive }) =>
            `text-decoration-none d-flex flex-column align-items-center ${isActive ? 'fw-bold' : 'text-secondary'}`
          }
          style={({ isActive }) => ({ color: isActive ? 'var(--fm-primary)' : undefined, minWidth: 54 })}
        >
          <TrendingUp size={19} />
          <span style={{ fontSize: 11 }}>{t('market')}</span>
        </NavLink>

        <button
          type="button"
          onClick={() => setShowMore(true)}
          className="btn btn-link text-decoration-none d-flex flex-column align-items-center p-0 text-secondary"
          style={{ minWidth: 54 }}
          aria-label={t('moreMenu')}
        >
          <MoreHorizontal size={19} />
          <span style={{ fontSize: 11 }}>{t('moreMenu')}</span>
        </button>
      </nav>

      <Offcanvas
        show={showMore}
        onHide={() => setShowMore(false)}
        placement="bottom"
        style={{ height: 'auto', maxHeight: '82vh', borderTopLeftRadius: '1.5rem', borderTopRightRadius: '1.5rem' }}
      >
        <Offcanvas.Header closeButton>
          <Offcanvas.Title className="h6 fw-bold" style={{ color: 'var(--fm-primary)' }}>
            {t('moreMenu')}
          </Offcanvas.Title>
        </Offcanvas.Header>
        <Offcanvas.Body className="pt-0 pb-4">
          <div className="mb-3 p-2 rounded-4 border d-flex align-items-center justify-content-between" style={{ backgroundColor: 'var(--fm-bg)' }}>
            <span className="small fw-semibold d-flex align-items-center gap-2 ms-2">
              <Globe size={16} style={{ color: 'var(--fm-primary)' }} /> App Language
            </span>
            <Form.Select
              size="sm"
              aria-label="Language"
              data-no-translate="true"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              style={{ width: 140 }}
            >
              <option value="en">English</option>
              <option value="hi">हिंदी (Hindi)</option>
              <option value="mr">मराठी (Marathi)</option>
            </Form.Select>
          </div>

          <ListGroup variant="flush">
            {moreLinks.map((item) => (
              <ListGroup.Item
                key={item.path}
                action
                onClick={() => handleMoreNav(item.path)}
                className="d-flex align-items-center gap-3 py-3 fw-semibold small border-bottom"
              >
                <span
                  className="rounded-circle d-inline-flex align-items-center justify-content-center"
                  style={{ width: 34, height: 34, backgroundColor: 'var(--fm-pale)', color: 'var(--fm-primary)' }}
                >
                  {item.icon}
                </span>
                <span>{item.name}</span>
              </ListGroup.Item>
            ))}
          </ListGroup>
        </Offcanvas.Body>
      </Offcanvas>
    </>
  );
};

export default BottomNav;
