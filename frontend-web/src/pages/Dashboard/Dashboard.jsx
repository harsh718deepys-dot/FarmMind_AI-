import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Container, Row, Col, Card, Button, Form, Modal, Badge
} from 'react-bootstrap';
import {
  Sprout, Plus, MapPin, FlaskConical,
  ArrowRight, RefreshCw, Volume2, Building2, Edit3, CheckCircle2, Trash2,
  Bell, Sun, WifiOff, Check
} from 'lucide-react';
import { useFarmMind } from '../../context/FarmMindContext';
import { fetchOpenMeteoWeather, formatLocationString } from '../../services/weatherService';
import { EmptyState, LocationSelector } from '../../components/ui/FarmUI';
import { getCropMedia } from '../../data/cropMedia';

const Dashboard = () => {
  const navigate = useNavigate();
  const {
    currentUser, farms, activeFarm, activeFarmId, setActiveFarm,
    addFarm, updateProfile, addCropToFarm, updateCrop, deleteCrop, getHarvestInfo,
    reminders, toggleReminder, sync, syncNow, speak, t,
  } = useFarmMind();

  const [showFarmModal, setShowFarmModal] = useState(false);
  const [editingFarm, setEditingFarm] = useState(false);
  const [showCropModal, setShowCropModal] = useState(false);
  const [editingCropId, setEditingCropId] = useState(null);
  const [cropToDelete, setCropToDelete] = useState(null);
  const [weatherInfo, setWeatherInfo] = useState(null);

  const dashLoc = activeFarm?.location || {};
  const userLoc = currentUser?.location || {};
  const dashLat = dashLoc?.latitude ?? activeFarm?.latitude ?? userLoc?.latitude ?? null;
  const dashLon = dashLoc?.longitude ?? activeFarm?.longitude ?? userLoc?.longitude ?? null;
  const dashLocStr = [
    dashLoc?.village || activeFarm?.village || userLoc?.village,
    dashLoc?.taluka || activeFarm?.taluka || userLoc?.taluka,
    dashLoc?.district || activeFarm?.district || userLoc?.district,
    dashLoc?.state || activeFarm?.state || userLoc?.state,
  ].filter(Boolean).join(', ');

  useEffect(() => {
    if (!dashLocStr && dashLat == null) return;
    let active = true;
    fetchOpenMeteoWeather({
      locationName: dashLocStr,
      latitude: dashLat,
      longitude: dashLon,
    })
      .then((data) => { if (active) setWeatherInfo(data); })
      .catch(() => { if (active) setWeatherInfo(null); });
    return () => { active = false; };
  }, [dashLocStr, dashLat, dashLon]);

  const [farmForm, setFarmForm] = useState({
    name: '',
    area: '',
    areaUnit: 'Acres',
    soilType: 'Black Cotton Soil',
    soilPH: '6.8',
    village: currentUser?.village || '',
    location: currentUser?.location || { state: '', district: '', taluka: '', village: '' },
    coordinates: '',
  });

  const [cropForm, setCropForm] = useState({
    name: 'Cotton',
    variety: '',
    sowingDate: new Date().toISOString().slice(0, 10),
    area: '1.5 Acres',
  });

  const openAddFarm = () => {
    setEditingFarm(false);
    setFarmForm({
      name: '',
      area: '',
      areaUnit: 'Acres',
      soilType: 'Black Cotton Soil',
      soilPH: '6.8',
      village: currentUser?.village || '',
      location: currentUser?.location || { state: '', district: '', taluka: '', village: '' },
      coordinates: '',
    });
    setShowFarmModal(true);
  };

  const openEditFarm = () => {
    if (!activeFarm) return;
    setEditingFarm(true);
    setFarmForm({
      name: activeFarm.name || '',
      area: activeFarm.area || '',
      areaUnit: 'Acres',
      soilType: activeFarm.soilType || 'Black Cotton Soil',
      soilPH: String(activeFarm.soilPH || '6.8'),
      village: activeFarm.village || '',
      location: activeFarm.location || { state: '', district: '', taluka: '', village: '' },
      coordinates: activeFarm.coordinates || '',
    });
    setShowFarmModal(true);
  };

  const handleSaveFarm = (e) => {
    e.preventDefault();
    if (!farmForm.name.trim() || !farmForm.area.trim()) return;
    const formattedArea = farmForm.area.toLowerCase().includes('acre') || farmForm.area.toLowerCase().includes('hect')
      ? farmForm.area
      : `${farmForm.area} ${farmForm.areaUnit}`;
    const formattedVillage = formatLocationString(farmForm.location) || farmForm.village;

    if (editingFarm) {
      updateProfile({
        name: farmForm.name.trim(),
        area: formattedArea,
        soilType: farmForm.soilType,
        soilPH: Number(farmForm.soilPH) || 6.8,
        village: formattedVillage,
        location: farmForm.location,
        coordinates: farmForm.coordinates,
      });
    } else {
      addFarm({ ...farmForm, village: formattedVillage, area: formattedArea });
    }
    setShowFarmModal(false);
  };

  const openAddCrop = () => {
    setEditingCropId(null);
    setCropForm({
      name: 'Cotton',
      variety: '',
      sowingDate: new Date().toISOString().slice(0, 10),
      area: '1.5 Acres',
    });
    setShowCropModal(true);
  };

  const openEditCrop = (e, crop) => {
    e.stopPropagation();
    setEditingCropId(crop.id);
    setCropForm({
      name: crop.name,
      variety: crop.variety || '',
      sowingDate: crop.sowingDate || '',
      area: crop.area || '',
    });
    setShowCropModal(true);
  };

  const handleSaveCrop = (e) => {
    e.preventDefault();
    if (editingCropId) {
      updateCrop(editingCropId, cropForm);
      setShowCropModal(false);
    } else {
      const created = addCropToFarm(cropForm);
      setShowCropModal(false);
      if (created?.id) navigate(`/crops/${created.id}`);
    }
  };

  const handleConfirmDeleteCrop = () => {
    if (!cropToDelete) return;
    deleteCrop(cropToDelete.id);
    setCropToDelete(null);
  };

  // First-Time Farmer Onboarding when 0 farms exist
  if (!farms || farms.length === 0) {
    return (
      <Container className="py-5" style={{ maxWidth: 620 }}>
        <Card className="fm-card border-0 p-3 p-md-4">
          <Card.Body>
            <div className="d-flex align-items-center gap-3 mb-4">
              <div className="rounded-3 d-flex align-items-center justify-content-center text-white" style={{ width: 48, height: 48, backgroundColor: 'var(--fm-primary)' }}>
                <Building2 size={24} />
              </div>
              <div>
                <h1 className="fm-display h4 fw-bold mb-1" style={{ color: 'var(--fm-primary)' }}>Create Your First Farm</h1>
                <p className="small mb-0" style={{ color: 'var(--fm-text-muted)' }}>
                  Welcome {currentUser?.fullName || 'Farmer'}! Tell us about your land so we can set up your crop profiles.
                </p>
              </div>
            </div>

            <Form onSubmit={handleSaveFarm}>
              <Form.Group className="mb-3">
                <Form.Label className="small fw-semibold">Farm Name *</Form.Label>
                <Form.Control required value={farmForm.name} onChange={(e) => setFarmForm({ ...farmForm, name: e.target.value })} placeholder="e.g., Shivar Plot 1" />
                <Form.Text className="text-muted">A simple name to recognize this field.</Form.Text>
              </Form.Group>

              <Row className="g-3 mb-3">
                <Col sm={7}>
                  <Form.Group>
                    <Form.Label className="small fw-semibold">Farm Area *</Form.Label>
                    <Form.Control required value={farmForm.area} onChange={(e) => setFarmForm({ ...farmForm, area: e.target.value })} placeholder="e.g., 3.5" />
                  </Form.Group>
                </Col>
                <Col sm={5}>
                  <Form.Group>
                    <Form.Label className="small fw-semibold">Unit</Form.Label>
                    <Form.Select value={farmForm.areaUnit} onChange={(e) => setFarmForm({ ...farmForm, areaUnit: e.target.value })}>
                      <option>Acres</option>
                      <option>Hectares</option>
                      <option>Gunthas</option>
                    </Form.Select>
                  </Form.Group>
                </Col>
              </Row>

              <Row className="g-3 mb-3">
                <Col sm={7}>
                  <Form.Group>
                    <Form.Label className="small fw-semibold">Soil Type *</Form.Label>
                    <Form.Select value={farmForm.soilType} onChange={(e) => setFarmForm({ ...farmForm, soilType: e.target.value })}>
                      <option>Black Cotton Soil</option>
                      <option>Red Loam Soil</option>
                      <option>Alluvial Soil</option>
                      <option>Clay / Paddy Soil</option>
                    </Form.Select>
                  </Form.Group>
                </Col>
                <Col sm={5}>
                  <Form.Group>
                    <Form.Label className="small fw-semibold">Soil pH (Optional)</Form.Label>
                    <Form.Control type="number" step="0.1" value={farmForm.soilPH} onChange={(e) => setFarmForm({ ...farmForm, soilPH: e.target.value })} />
                  </Form.Group>
                </Col>
              </Row>

              <div className="mb-4">
                <LocationSelector
                  value={farmForm.location}
                  onChange={(loc) => setFarmForm((prev) => ({ ...prev, location: loc, village: formatLocationString(loc) }))}
                />
              </div>

              <Button type="submit" className="btn-fm-primary w-100">
                Create Farm &amp; Continue
              </Button>
            </Form>
          </Card.Body>
        </Card>
      </Container>
    );
  }

  const crops = activeFarm?.crops || [];
  const totalScans = crops.reduce((sum, c) => sum + (c.scans?.length || 0), 0);
  const pendingTasks = reminders.filter((r) => !r.done);
  const firstName = (currentUser?.fullName || currentUser?.username || 'Farmer').split(' ')[0];
  const initials = firstName.slice(0, 2).toUpperCase();

  return (
    <Container fluid="xl" className="py-3 py-md-4 px-3 px-md-4 fm-animate-in">
      {/* 1. Personalized Editorial Greeting Header */}
      <div className="d-flex align-items-center justify-content-between gap-3 mb-3">
        <div className="d-flex align-items-center gap-3">
          <div
            onClick={() => navigate('/profile')}
            className="rounded-circle d-flex align-items-center justify-content-center fw-bold flex-shrink-0"
            style={{ width: 48, height: 48, backgroundColor: 'var(--fm-primary)', color: '#FFFFFF', cursor: 'pointer' }}
            title="Profile & Settings"
          >
            {initials}
          </div>
          <div>
            <h1 className="fm-display h4 fw-bold mb-0" style={{ color: 'var(--fm-dark)' }}>
              Hello, {firstName}
            </h1>
            <p className="small mb-0" style={{ color: 'var(--fm-text-muted)' }}>
              Let&apos;s take care of your farm today.
            </p>
          </div>
        </div>

        <div className="d-flex align-items-center gap-2">
          <Button
            size="sm"
            variant="light"
            aria-label="Read Farm Status"
            className="rounded-circle border p-2 d-inline-flex align-items-center justify-content-center"
            style={{ width: 40, height: 40 }}
            onClick={() => speak(`Hello ${firstName}. Active farm ${activeFarm?.name}, ${crops.length} crops, ${pendingTasks.length} tasks pending today.`)}
          >
            <Volume2 size={17} style={{ color: 'var(--fm-primary)' }} />
          </Button>
          <Button
            size="sm"
            variant="light"
            aria-label="Tasks & Notifications"
            className="rounded-circle border p-2 position-relative d-inline-flex align-items-center justify-content-center"
            style={{ width: 40, height: 40 }}
            onClick={() => navigate('/tasks')}
          >
            <Bell size={17} style={{ color: 'var(--fm-primary)' }} />
            {pendingTasks.length > 0 && (
              <span
                className="position-absolute top-0 end-0 rounded-circle"
                style={{ width: 10, height: 10, backgroundColor: 'var(--fm-lime)', border: '2px solid #FFFFFF' }}
              />
            )}
          </Button>
        </div>
      </div>

      {/* 2. Farm Switcher & Action Bar */}
      <div className="fm-card p-3 mb-3 d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <Form.Select
            size="sm"
            aria-label="Select Farm"
            value={activeFarmId || activeFarm?.id}
            onChange={(e) => setActiveFarm(e.target.value)}
            className="fw-bold rounded-pill"
            style={{ width: 'auto', minWidth: 190, backgroundColor: 'var(--fm-bg)' }}
          >
            {farms.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} ({f.area})
              </option>
            ))}
          </Form.Select>
          <span className="badge rounded-pill fm-badge-fresh px-3 py-2 d-inline-flex align-items-center gap-1">
            <MapPin size={12} /> {activeFarm?.village || 'Location not set'}
          </span>
          <span className="badge rounded-pill fm-badge-fresh px-3 py-2 d-inline-flex align-items-center gap-1">
            <FlaskConical size={12} /> {activeFarm?.soilType} (pH {activeFarm?.soilPH})
          </span>
        </div>
        <div className="d-flex align-items-center gap-2">
          <Button size="sm" className="btn-fm-secondary py-1 px-3 d-inline-flex align-items-center gap-1" style={{ minHeight: 34 }} onClick={openAddFarm}>
            <Plus size={14} /> {t('addFarm')}
          </Button>
          <Button size="sm" className="btn-fm-secondary py-1 px-3 d-inline-flex align-items-center gap-1" style={{ minHeight: 34 }} onClick={openEditFarm}>
            <Edit3 size={14} /> {t('editFarm')}
          </Button>
        </div>
      </div>

      {/* 3. Side-by-Side Weather & Offline-First Sync Cards */}
      <Row className="g-3 mb-4">
        <Col xs={6} lg={4}>
          <div
            className="fm-pale-card p-3 h-100 d-flex flex-column justify-content-between"
            style={{ cursor: 'pointer' }}
            onClick={() => navigate('/weather')}
          >
            <div className="d-flex justify-content-between align-items-start gap-2">
              <div className="small fw-semibold text-truncate" style={{ color: 'var(--fm-primary)' }}>
                {weatherInfo?.location || activeFarm?.village || 'Weather'}
              </div>
              <Sun size={20} style={{ color: 'var(--fm-gold)', flexShrink: 0 }} />
            </div>
            <div className="mt-2">
              <div className="fm-display h3 fw-bold mb-0" style={{ color: 'var(--fm-dark)' }}>
                {weatherInfo ? `${weatherInfo.current.temp}°C` : '—'}
              </div>
              <div className="small" style={{ color: 'var(--fm-text-muted)' }}>
                {weatherInfo
                  ? `Rain ${weatherInfo.daily?.[0]?.rainProb ?? 0}% • ${weatherInfo.daily?.[0]?.spray}`
                  : 'Weather unavailable offline'}
              </div>
            </div>
          </div>
        </Col>

        <Col xs={6} lg={4}>
          <div
            className="p-3 h-100 d-flex flex-column justify-content-between rounded-4"
            style={{
              backgroundColor: sync.backendConnected ? 'var(--fm-lime)' : 'var(--fm-warning-bg)',
              color: sync.backendConnected ? 'var(--fm-dark)' : 'var(--fm-warning-text)',
              cursor: 'pointer',
            }}
            onClick={syncNow}
          >
            <div className="d-flex justify-content-between align-items-center gap-1">
              <span className="small fw-bold d-inline-flex align-items-center gap-1">
                {sync.backendConnected ? <Check size={15} /> : <WifiOff size={15} />}
                {sync.backendConnected ? 'Synced' : 'Offline Ready'}
              </span>
              <RefreshCw size={14} className={sync.isSyncing ? 'animate-spin' : ''} />
            </div>
            <div className="mt-2">
              <div className="fw-bold small">
                {sync.backendConnected
                  ? (sync.lastSynced ? `Last sync: ${sync.lastSynced}` : 'Backend connected')
                  : `${sync.pendingCount} pending${sync.failedCount > 0 ? `, ${sync.failedCount} failed` : ''}`}
              </div>
              <div style={{ fontSize: 11 }} className="opacity-75">
                {sync.backendConnected ? `${totalScans} recorded scan(s)` : 'Tap to retry sync'}
              </div>
            </div>
          </div>
        </Col>

        <Col xs={12} lg={4}>
          <div className="fm-dark-card p-3 h-100 d-flex align-items-center justify-content-between gap-2">
            <div>
              <div className="small text-white text-opacity-75">Farm Summary</div>
              <div className="fm-display h5 fw-bold mb-0 text-white">
                {crops.length} Active {crops.length === 1 ? 'Crop' : 'Crops'} • {totalScans} {totalScans === 1 ? 'Scan' : 'Scans'}
              </div>
            </div>
            <Button
              size="sm"
              className="btn-fm-lime px-3"
              style={{ minHeight: 38 }}
              onClick={() => navigate('/disease-detection')}
            >
              Scan Leaf
            </Button>
          </div>
        </Col>
      </Row>

      {/* 4. Today's Tasks (Real Application Data Only) */}
      <div className="mb-4">
        <div className="d-flex justify-content-between align-items-center mb-2">
          <h2 className="fm-display h5 fw-bold mb-0" style={{ color: 'var(--fm-dark)' }}>
            {pendingTasks.length} {pendingTasks.length === 1 ? 'Task' : 'Tasks'} for Today
          </h2>
          <Button size="sm" variant="link" className="fw-semibold text-decoration-none p-0" style={{ color: 'var(--fm-secondary)' }} onClick={() => navigate('/tasks')}>
            View All →
          </Button>
        </div>

        <div className="d-flex flex-column gap-2">
          {reminders.slice(0, 3).map((r) => (
            <div
              key={r.id}
              onClick={() => toggleReminder(r.id)}
              className="fm-card px-3 py-2.5 d-flex justify-content-between align-items-center gap-2"
              style={{ cursor: 'pointer', opacity: r.done ? 0.65 : 1 }}
            >
              <div className="d-flex align-items-center gap-3">
                <span
                  className="rounded-circle d-inline-flex align-items-center justify-content-center flex-shrink-0"
                  style={{
                    width: 34,
                    height: 34,
                    backgroundColor: r.done ? 'var(--fm-lime)' : 'var(--fm-pale)',
                    color: 'var(--fm-dark)',
                  }}
                >
                  <CheckCircle2 size={17} />
                </span>
                <div>
                  <div className={`small fw-bold ${r.done ? 'text-decoration-line-through' : ''}`}>{r.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--fm-text-muted)' }}>{r.category} • {r.due}</div>
                </div>
              </div>
              <Badge pill className={r.done ? 'fm-badge-lime' : r.due?.toLowerCase().includes('today') ? 'fm-badge-gold' : 'fm-badge-fresh'}>
                {r.done ? 'Completed' : r.due?.toLowerCase().includes('today') ? 'Due Today' : 'Upcoming'}
              </Badge>
            </div>
          ))}
        </div>
      </div>

      {/* 5. My Crops Section (Signature Contrasting Cards) */}
      <div className="d-flex justify-content-between align-items-center mb-3">
        <div>
          <h2 className="fm-display h4 fw-bold mb-0" style={{ color: 'var(--fm-dark)' }}>
            My Crops
          </h2>
          <p className="small mb-0" style={{ color: 'var(--fm-text-muted)' }}>
            {activeFarm?.name} • Tap a crop to open Crop Intelligence
          </p>
        </div>
        <Button className="btn-fm-lime px-3 py-2 d-inline-flex align-items-center gap-1 text-nowrap flex-shrink-0" style={{ minHeight: 40 }} onClick={openAddCrop}>
          <span>{t('addCrop')}</span>
          <Plus size={16} />
        </Button>
      </div>

      {crops.length === 0 ? (
        <EmptyState
          icon={<Sprout size={28} />}
          title={`No crops registered in ${activeFarm?.name} yet`}
          description="Add your first crop (Cotton, Maize, or Rice) to start tracking growth, harvest progress, and leaf health."
          action={
            <Button className="btn-fm-lime" onClick={() => setShowCropModal(true)}>
              Add First Crop
            </Button>
          }
        />
      ) : (
        <Row className="g-3 g-md-4 mb-5">
          {crops.map((crop) => {
            const h = getHarvestInfo(crop);
            const hasScans = (crop.scans?.length || 0) > 0;
            const media = getCropMedia(crop.name);
            const healthText = hasScans && crop.healthScore != null ? `${crop.healthScore}% Health` : t('notAssessed');
            const mutedStyle = media.isDark ? { color: 'rgba(255,255,255,0.72)' } : { color: 'var(--fm-text-muted)' };
            return (
              <Col md={6} lg={4} key={crop.id}>
                <div
                  className={`fm-crop-card ${media.cardClass} p-3 h-100 d-flex align-items-center gap-3`}
                  onClick={() => navigate(`/crops/${crop.id}`)}
                >
                  <img src={media.image} alt={crop.name} className="fm-crop-thumb" />

                  <div className="flex-grow-1 min-w-0">
                    <div className="d-flex justify-content-between align-items-start gap-2 mb-1">
                      <div>
                        <h3 className="h5 fw-bold mb-0">{crop.name}</h3>
                        <div className="small text-truncate" style={mutedStyle}>
                          {crop.variety || 'Standard variety'}
                        </div>
                      </div>
                      <span className={`badge rounded-pill ${media.isDark ? 'fm-badge-lime' : 'fm-badge-fresh'}`}>
                        {h.stage}
                      </span>
                    </div>

                    <div className="small mb-2" style={mutedStyle}>
                      <span>Sown: {crop.sowingDate || t('notAvailable')}</span>
                      <span className="mx-1">•</span>
                      <span>{h.elapsed} Days</span>
                      <div>
                        Health: <strong>{healthText}</strong>
                      </div>
                    </div>

                    <div className="d-flex align-items-center justify-content-between gap-2">
                      <div className="d-flex gap-1" onClick={(e) => e.stopPropagation()}>
                        <Button
                          size="sm"
                          variant={media.isDark ? 'dark' : 'light'}
                          className="border p-1.5 rounded-circle"
                          aria-label={`Edit ${crop.name}`}
                          onClick={(e) => openEditCrop(e, crop)}
                        >
                          <Edit3 size={13} />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline-danger"
                          className="p-1.5 rounded-circle"
                          aria-label={`Delete ${crop.name}`}
                          onClick={(e) => { e.stopPropagation(); setCropToDelete(crop); }}
                        >
                          <Trash2 size={13} />
                        </Button>
                      </div>

                      <span
                        className="rounded-circle d-inline-flex align-items-center justify-content-center"
                        style={{
                          width: 36,
                          height: 36,
                          backgroundColor: media.isDark ? 'var(--fm-lime)' : 'var(--fm-primary)',
                          color: media.isDark ? 'var(--fm-dark)' : '#FFFFFF',
                        }}
                        aria-label={t('openCropProfile')}
                      >
                        <ArrowRight size={16} />
                      </span>
                    </div>
                  </div>
                </div>
              </Col>
            );
          })}
        </Row>
      )}

      {/* Quick Agricultural Shortcuts Strip */}
      <Row className="g-3 mb-4">
        <Col sm={4}>
          <Card className="fm-card fm-card-hover h-100" style={{ cursor: 'pointer' }} onClick={() => navigate('/agro-shops')}>
            <Card.Body className="p-3 d-flex align-items-center justify-content-between">
              <div>
                <div className="small fw-bold" style={{ color: 'var(--fm-primary)' }}>Agro-Shop Finder</div>
                <div style={{ fontSize: 12, color: 'var(--fm-text-muted)' }}>Verified nearby input dealers</div>
              </div>
              <ArrowRight size={16} style={{ color: 'var(--fm-secondary)' }} />
            </Card.Body>
          </Card>
        </Col>
        <Col sm={4}>
          <Card className="fm-card fm-card-hover h-100" style={{ cursor: 'pointer' }} onClick={() => navigate('/mandi')}>
            <Card.Body className="p-3 d-flex align-items-center justify-content-between">
              <div>
                <div className="small fw-bold" style={{ color: 'var(--fm-primary)' }}>Mandi Prices</div>
                <div style={{ fontSize: 12, color: 'var(--fm-text-muted)' }}>Live AGMARKNET ₹/Quintal</div>
              </div>
              <ArrowRight size={16} style={{ color: 'var(--fm-secondary)' }} />
            </Card.Body>
          </Card>
        </Col>
        <Col sm={4}>
          <Card className="fm-card fm-card-hover h-100" style={{ cursor: 'pointer' }} onClick={() => navigate('/community')}>
            <Card.Body className="p-3 d-flex align-items-center justify-content-between">
              <div>
                <div className="small fw-bold" style={{ color: 'var(--fm-primary)' }}>Community &amp; Experts</div>
                <div style={{ fontSize: 12, color: 'var(--fm-text-muted)' }}>Peer discussions &amp; consultations</div>
              </div>
              <ArrowRight size={16} style={{ color: 'var(--fm-secondary)' }} />
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Prominent Floating "+" Button for Adding a Crop */}
      <button
        type="button"
        aria-label="Quick Add Crop"
        onClick={openAddCrop}
        className="fm-fab-circle position-fixed d-none d-md-inline-flex"
        style={{ bottom: '6rem', right: '1.5rem', zIndex: 1035 }}
      >
        <Plus size={24} />
      </button>

      {/* Add / Edit Farm Modal */}
      <Modal show={showFarmModal} onHide={() => setShowFarmModal(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title className="h5 fw-bold">{editingFarm ? 'Edit Farm Details' : 'Add Another Farm'}</Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleSaveFarm}>
          <Modal.Body className="space-y-3">
            <Form.Group className="mb-3">
              <Form.Label className="small fw-semibold">Farm Name *</Form.Label>
              <Form.Control required value={farmForm.name} onChange={(e) => setFarmForm({ ...farmForm, name: e.target.value })} placeholder="North Plot" />
            </Form.Group>
            <Row className="g-2 mb-3">
              <Col sm={7}>
                <Form.Label className="small fw-semibold">Area *</Form.Label>
                <Form.Control required value={farmForm.area} onChange={(e) => setFarmForm({ ...farmForm, area: e.target.value })} placeholder="2.0" />
              </Col>
              <Col sm={5}>
                <Form.Label className="small fw-semibold">Unit</Form.Label>
                <Form.Select value={farmForm.areaUnit} onChange={(e) => setFarmForm({ ...farmForm, areaUnit: e.target.value })}>
                  <option>Acres</option>
                  <option>Hectares</option>
                </Form.Select>
              </Col>
            </Row>
            <Row className="g-2 mb-3">
              <Col sm={8}>
                <Form.Label className="small fw-semibold">Soil Type</Form.Label>
                <Form.Select value={farmForm.soilType} onChange={(e) => setFarmForm({ ...farmForm, soilType: e.target.value })}>
                  <option>Black Cotton Soil</option>
                  <option>Red Loam Soil</option>
                  <option>Alluvial Soil</option>
                  <option>Clay / Paddy Soil</option>
                </Form.Select>
              </Col>
              <Col sm={4}>
                <Form.Label className="small fw-semibold">Soil pH</Form.Label>
                <Form.Control type="number" step="0.1" value={farmForm.soilPH} onChange={(e) => setFarmForm({ ...farmForm, soilPH: e.target.value })} />
              </Col>
            </Row>
            <LocationSelector
              size="sm"
              value={farmForm.location}
              onChange={(loc) => setFarmForm((prev) => ({ ...prev, location: loc, village: formatLocationString(loc) }))}
            />
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={() => setShowFarmModal(false)}>Cancel</Button>
            <Button type="submit" className="btn-fm-primary">Save Farm</Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* Add / Edit Crop Modal */}
      <Modal show={showCropModal} onHide={() => setShowCropModal(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title className="h5 fw-bold">
            {editingCropId ? (
              'Edit Crop Profile'
            ) : (
              <>
                <span>Add Crop to:</span> <span>{activeFarm?.name}</span>
              </>
            )}
          </Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleSaveCrop}>
          <Modal.Body>
            <Form.Group className="mb-3">
              <Form.Label className="small fw-semibold">Crop *</Form.Label>
              <Form.Select value={cropForm.name} onChange={(e) => setCropForm({ ...cropForm, name: e.target.value })}>
                <option value="Cotton">Cotton</option>
                <option value="Maize">Maize</option>
                <option value="Rice">Rice (Paddy)</option>
              </Form.Select>
            </Form.Group>
            <Form.Group className="mb-3">
              <Form.Label className="small fw-semibold">Variety</Form.Label>
              <Form.Control value={cropForm.variety} onChange={(e) => setCropForm({ ...cropForm, variety: e.target.value })} placeholder="e.g., BG-II Hybrid" />
            </Form.Group>
            <Row className="g-2">
              <Col sm={6}>
                <Form.Label className="small fw-semibold">Sowing Date</Form.Label>
                <Form.Control type="date" value={cropForm.sowingDate} onChange={(e) => setCropForm({ ...cropForm, sowingDate: e.target.value })} />
              </Col>
              <Col sm={6}>
                <Form.Label className="small fw-semibold">Cultivated Area</Form.Label>
                <Form.Control value={cropForm.area} onChange={(e) => setCropForm({ ...cropForm, area: e.target.value })} placeholder="1.5 Acres" />
              </Col>
            </Row>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={() => setShowCropModal(false)}>Cancel</Button>
            <Button type="submit" className="btn-fm-primary">{editingCropId ? 'Save Changes' : 'Create Crop Profile'}</Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* Delete Crop Confirmation Modal */}
      <Modal show={Boolean(cropToDelete)} onHide={() => setCropToDelete(null)} centered>
        <Modal.Header closeButton>
          <Modal.Title className="h5 fw-bold text-danger">Delete Crop Profile?</Modal.Title>
        </Modal.Header>
        <Modal.Body className="small">
          <p className="mb-2">
            Are you sure you want to delete <strong>{cropToDelete?.name}</strong> ({cropToDelete?.variety || 'Standard'}) from <strong>{activeFarm?.name}</strong>?
          </p>
          {((cropToDelete?.scans?.length || 0) > 0 || (cropToDelete?.treatments?.length || 0) > 0) && (
            <div className="alert alert-warning py-2 mb-0">
              This crop has {cropToDelete?.scans?.length || 0} scan(s) and {cropToDelete?.treatments?.length || 0} treatment record(s) that will also be removed. Unrelated crops and farms will remain untouched.
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setCropToDelete(null)}>Cancel</Button>
          <Button variant="danger" onClick={handleConfirmDeleteCrop}>Delete Crop</Button>
        </Modal.Footer>
      </Modal>
    </Container>
  );
};

export default Dashboard;
