import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Container, Card, Button, Form, Row, Col, Badge, Alert } from 'react-bootstrap';
import { User, LogOut, RefreshCw, MapPin, Phone, Bell, Edit3, Wifi, WifiOff, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useFarmMind } from '../context/FarmMindContext';
import { isMapsConfigured } from '../services/mapsService';
import { isSarvamConfigured } from '../services/sarvamService';
import { isFcmConfigured, requestPushNotifications } from '../services/notificationService';
import { isAgoraConfigured } from '../services/agoraService';
import { getCustomServerUrl, setCustomServerUrl } from '../services/apiClient';
import { SectionHeader, LocationSelector } from '../components/ui/FarmUI';

const Profile = () => {
  const navigate = useNavigate();
  const { currentUser, farms, language, setLanguage, sync, syncQueue, syncNow, logoutUser, updateUserLocation } = useFarmMind();
  const [pushMsg, setPushMsg] = useState('');
  const [serverUrl, setServerUrl] = useState(() => getCustomServerUrl());
  const [serverSavedMsg, setServerSavedMsg] = useState('');
  const [editingLoc, setEditingLoc] = useState(false);
  const [locForm, setLocForm] = useState({
    state: currentUser?.location?.state || '',
    district: currentUser?.location?.district || '',
    taluka: currentUser?.location?.taluka || '',
    village: currentUser?.location?.village || '',
    latitude: currentUser?.location?.latitude ?? null,
    longitude: currentUser?.location?.longitude ?? null,
  });

  const handleSaveLocation = (e) => {
    e.preventDefault();
    if (!locForm.state || !locForm.district || !locForm.taluka || !locForm.village) return;
    updateUserLocation(locForm);
    setEditingLoc(false);
  };

  const handleLogout = () => {
    logoutUser();
    navigate('/login');
  };

  return (
    <Container style={{ maxWidth: 820 }} className="py-4 px-3">
      <SectionHeader
        title="Farmer Profile & Settings"
        subtitle="Manage account details, verified location, language preference, and offline sync queue"
      />

      {/* Screen 10: Sync & Offline Control Card */}
      <Card className="fm-card border-0 mb-4 overflow-hidden">
        <div
          className="p-4 text-white d-flex flex-wrap align-items-center justify-content-between gap-3"
          style={{ backgroundColor: sync.backendConnected ? 'var(--fm-primary)' : 'var(--fm-dark)' }}
        >
          <div className="d-flex align-items-center gap-3">
            <div
              className="rounded-circle d-flex align-items-center justify-content-center"
              style={{ width: 52, height: 52, backgroundColor: 'rgba(117, 233, 87, 0.2)', color: 'var(--fm-lime)' }}
            >
              {sync.backendConnected ? <Wifi size={24} /> : <WifiOff size={24} />}
            </div>
            <div>
              <h2 className="h5 fw-bold mb-0 text-white">
                {sync.backendConnected ? 'Synced & Offline Ready' : 'Offline Ready (Backend Offline)'}
              </h2>
              <div className="small text-white text-opacity-75">
                Core disease scanner, crop profiles &amp; guides work without internet.
              </div>
            </div>
          </div>
          <Badge pill className={sync.backendConnected ? 'fm-badge-lime px-3 py-2' : 'fm-badge-gold px-3 py-2'}>
            {sync.backendConnected ? 'Synced' : 'Local Queue'}
          </Badge>
        </div>

        <Card.Body className="p-4 d-flex flex-column gap-3">
          <div className="d-flex justify-content-between align-items-center border-bottom pb-2 small">
            <span className="text-muted">Last Synced</span>
            <strong className="d-inline-flex align-items-center gap-1">
              {sync.backendConnected && <CheckCircle2 size={15} style={{ color: 'var(--fm-secondary)' }} />}
              {sync.lastSynced || (sync.backendConnected ? 'Confirmed this session' : 'Not synced yet')}
            </strong>
          </div>
          <div className="d-flex justify-content-between align-items-center border-bottom pb-2 small">
            <span className="text-muted">Pending Sync</span>
            <strong>{sync.pendingCount} operation(s)</strong>
          </div>
          <div className="d-flex justify-content-between align-items-center border-bottom pb-2 small">
            <span className="text-muted">Failed Sync</span>
            <strong className={sync.failedCount > 0 ? 'text-danger d-inline-flex align-items-center gap-1' : ''}>
              {sync.failedCount > 0 && <AlertCircle size={14} />}
              {sync.failedCount} operation(s)
            </strong>
          </div>
          <div className="d-flex justify-content-between align-items-center pb-1 small">
            <span className="text-muted">Firebase Account</span>
            <strong style={{ color: sync.firebaseUid ? 'var(--fm-secondary)' : 'var(--fm-text-muted)' }}>
              {sync.firebaseUid ? `${sync.cloudStatus || 'Connected'} (${sync.firebaseUid.slice(0, 8)}...)` : 'Sign in online to link Firebase'}
            </strong>
          </div>
          <Button className="btn-fm-primary w-100 d-inline-flex align-items-center justify-content-center gap-2" onClick={syncNow}>
            <RefreshCw size={16} className={sync.isSyncing ? 'animate-spin' : ''} /> Retry Sync
          </Button>
          <div className="pt-2 border-top">
            <Form.Label className="small fw-semibold mb-1">Backend Server URL (Optional Wi-Fi / LAN Override)</Form.Label>
            <div className="d-flex gap-2">
              <Form.Control
                size="sm"
                value={serverUrl}
                onChange={(e) => setServerUrl(e.target.value)}
                placeholder={import.meta.env.VITE_LAN_API_BASE || 'http://192.168.1.33:8000'}
              />
              <Button
                size="sm"
                className="btn-fm-secondary py-1 px-3 text-nowrap"
                style={{ minHeight: 34 }}
                onClick={() => {
                  setCustomServerUrl(serverUrl);
                  setServerSavedMsg('Saved');
                  setTimeout(() => setServerSavedMsg(''), 2500);
                  syncNow();
                }}
              >
                {serverSavedMsg || 'Connect'}
              </Button>
            </div>
          </div>
        </Card.Body>
      </Card>

      <Card className="fm-card border-0 mb-4">
        <Card.Body className="p-4">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
            <div className="d-flex align-items-center gap-3">
              <div className="rounded-circle d-flex align-items-center justify-content-center" style={{ width: 56, height: 56, backgroundColor: '#EAF2DB', color: 'var(--fm-primary)' }}>
                <User size={28} />
              </div>
              <div>
                <h2 className="h5 fw-bold mb-0">{currentUser?.fullName || 'Farmer'}</h2>
                <div className="small text-muted">@{currentUser?.username} • {farms.length} Farm(s)</div>
              </div>
            </div>
            <Badge pill className={sync.backendConnected ? 'fm-badge-fresh px-3 py-2' : 'fm-badge-gold px-3 py-2'}>
              {sync.backendConnected ? 'Backend Synced' : 'Local Queue Only (Backend Offline)'}
            </Badge>
          </div>

          <Row className="g-3 small mb-4">
            <Col sm={5}>
              <div className="p-3 rounded-3 border h-100">
                <div className="text-muted mb-1"><Phone size={13} className="me-1" />Mobile</div>
                <strong>{currentUser?.mobile || 'Not set'}</strong>
              </div>
            </Col>
            <Col sm={7}>
              <div className="p-3 rounded-3 border h-100">
                <div className="d-flex justify-content-between align-items-center mb-1">
                  <span className="text-muted"><MapPin size={13} className="me-1" />Verified Location</span>
                  <Button size="sm" variant="link" className="p-0 fw-bold text-decoration-none" onClick={() => setEditingLoc((v) => !v)}>
                    <Edit3 size={13} className="me-1" />{editingLoc ? 'Cancel' : 'Edit'}
                  </Button>
                </div>
                <strong>{currentUser?.village || 'Not set'}</strong>
              </div>
            </Col>
          </Row>

          {editingLoc && (
            <Form onSubmit={handleSaveLocation} className="mb-4">
              <LocationSelector size="sm" value={locForm} onChange={setLocForm} />
              <Button type="submit" size="sm" className="btn-fm-primary mt-2">Save Location</Button>
            </Form>
          )}

          <Form.Group className="mb-4" style={{ maxWidth: 260 }}>
            <Form.Label className="small fw-semibold">App Language</Form.Label>
            <Form.Select data-no-translate="true" value={language} onChange={(e) => setLanguage(e.target.value)}>
              <option value="en">English</option>
              <option value="hi">हिंदी (Hindi)</option>
              <option value="mr">मराठी (Marathi)</option>
            </Form.Select>
          </Form.Group>

          <div className="d-flex flex-wrap gap-2 mb-4">
            <Button className="btn-fm-primary d-inline-flex align-items-center gap-2" onClick={syncNow}>
              <RefreshCw size={16} /> Attempt Sync ({sync.pendingCount} pending, {sync.failedCount} failed)
            </Button>
            <Button
              variant="outline-success"
              className="d-inline-flex align-items-center gap-2"
              onClick={async () => {
                try {
                  const res = await requestPushNotifications();
                  setPushMsg(res.message);
                } catch (err) {
                  setPushMsg(err.message);
                }
              }}
            >
              <Bell size={16} /> Enable Push (FCM)
            </Button>
            <Button variant="outline-danger" className="d-inline-flex align-items-center gap-2" onClick={handleLogout}>
              <LogOut size={16} /> Logout
            </Button>
          </div>

          {pushMsg && <Alert variant="info" className="small py-2 mb-3">{pushMsg}</Alert>}

          <div className="p-3 rounded-3 border small">
            <div className="fw-bold mb-2">Connected APIs Status</div>
            <div className="d-flex flex-wrap gap-2">
              <Badge pill className="fm-badge-fresh">1. Open-Meteo: Active (Keyless)</Badge>
              <Badge pill className={isMapsConfigured() ? 'fm-badge-fresh' : 'fm-badge-gold'}>2. Google Maps: {isMapsConfigured() ? 'Configured' : 'Key Missing (.env)'}</Badge>
              <Badge pill className={isSarvamConfigured() ? 'fm-badge-fresh' : 'fm-badge-gold'}>3. Sarvam AI: {isSarvamConfigured() ? 'Configured' : 'Fallback Web Speech'}</Badge>
              <Badge pill className={isFcmConfigured() ? 'fm-badge-fresh' : 'fm-badge-gold'}>4. Firebase FCM: {isFcmConfigured() ? 'Configured' : 'Local Alerts Only'}</Badge>
              <Badge pill className={isAgoraConfigured() ? 'fm-badge-fresh' : 'fm-badge-gold'}>5. Agora RTC: {isAgoraConfigured() ? 'Configured' : 'Key Missing (.env)'}</Badge>
            </div>
          </div>
        </Card.Body>
      </Card>

      <Card className="fm-card border-0">
        <Card.Body className="p-4">
          <h3 className="h6 fw-bold mb-3">Offline Sync Queue ({syncQueue.length})</h3>
          {!sync.backendConnected && (
            <Alert variant="info" className="small py-2">
              Local queue only / Backend not connected. Operations remain persisted in your browser until a backend sync endpoint confirms them.
            </Alert>
          )}
          {syncQueue.length === 0 ? (
            <p className="small text-muted mb-0">No queued operations yet.</p>
          ) : (
            <div className="d-flex flex-column gap-2">
              {syncQueue.slice(-8).reverse().map((op) => (
                <div key={op.id} className="p-2.5 rounded-3 border d-flex justify-content-between align-items-center small">
                  <div>
                    <div className="fw-semibold">{op.summary}</div>
                    <div style={{ fontSize: 11, color: 'var(--fm-text-muted)' }}>
                      {op.type} • Retries: {op.retryCount} {op.error ? `• ${op.error}` : ''}
                    </div>
                  </div>
                  <Badge pill className={op.status === 'synced' ? 'fm-badge-fresh' : op.status === 'failed' ? 'fm-badge-danger' : 'fm-badge-gold'}>
                    {op.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card.Body>
      </Card>
    </Container>
  );
};

export default Profile;
