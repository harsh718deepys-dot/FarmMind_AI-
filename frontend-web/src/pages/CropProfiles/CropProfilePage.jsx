import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Container, Row, Col, Card, Nav, Button, Badge, Form, Alert, ProgressBar, Spinner, Modal
} from 'react-bootstrap';
import {
  ArrowLeft, Sprout, Bot, Activity, TrendingUp,
  Calendar, Send, Mic, Volume2, AlertTriangle, CheckCircle2, History, Plus, Pill, Edit3, Trash2, Clock, ArrowRight, MessageSquare, Leaf
} from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useFarmMind } from '../../context/FarmMindContext';
import { fetchOpenMeteoWeather, computeCropWeatherAdvisory } from '../../services/weatherService';
import { getCropMedia } from '../../data/cropMedia';
import DiseaseDetection from '../../features/diagnosis/DiseaseDetection';

const CropProfilePage = () => {
  const { cropId } = useParams();
  const navigate = useNavigate();
  const {
    currentUser, sync, getCropById, getHarvestInfo,
    updateCrop, deleteCrop, speak, startVoiceInput, t,
    assistantThreads, activeAssistantThread, createAssistantThread,
    selectAssistantThread, deleteAssistantThread, sendAssistantMessage,
  } = useFarmMind();

  const { farm, crop } = getCropById(cropId);
  const harvest = getHarvestInfo(crop);

  const [tab, setTab] = useState('overview');
  const [chatInput, setChatInput] = useState('');
  const [chatTyping, setChatTyping] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceErr, setVoiceErr] = useState('');
  const [showAssistantHistory, setShowAssistantHistory] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [liveWeather, setLiveWeather] = useState(null);
  const [weatherErr, setWeatherErr] = useState('');

  const fLoc = farm?.location || {};
  const uLoc = currentUser?.location || {};
  const farmVillage = fLoc?.village || farm?.village || uLoc?.village || '';
  const farmTaluka = fLoc?.taluka || farm?.taluka || uLoc?.taluka || '';
  const farmDistrict = fLoc?.district || farm?.district || uLoc?.district || '';
  const farmState = fLoc?.state || farm?.state || uLoc?.state || '';
  const farmLat = fLoc?.latitude ?? farm?.latitude ?? uLoc?.latitude ?? null;
  const farmLon = fLoc?.longitude ?? farm?.longitude ?? uLoc?.longitude ?? null;
  const farmLocString = [farmVillage, farmTaluka, farmDistrict, farmState].filter(Boolean).join(', ');

  useEffect(() => {
    let active = true;
    fetchOpenMeteoWeather({
      locationName: farmLocString || 'Baramati',
      latitude: farmLat,
      longitude: farmLon,
    })
      .then((data) => {
        if (active) {
          setLiveWeather(data);
          setWeatherErr('');
        }
      })
      .catch((err) => { if (active) setWeatherErr(err.message); });
    return () => { active = false; };
  }, [farmLocString, farmLat, farmLon]);
  const [editForm, setEditForm] = useState({
    name: crop.name || 'Cotton',
    variety: crop.variety || '',
    sowingDate: crop.sowingDate || '',
    area: crop.area || '',
  });

  const growthData = [...(crop.scans || [])]
    .reverse()
    .map((s, idx) => ({ name: s.date || `Scan ${idx + 1}`, health: s.healthScore, severity: s.severity }));

  const calendarMilestones = [
    { stage: 'Sowing & Basal Dose', window: 'Day 1 – 15', status: harvest.elapsed > 15 ? 'Done' : 'Active', task: 'Seed treatment + Vermicompost 500 kg/acre' },
    { stage: 'Vegetative Growth', window: 'Day 16 – 55', status: harvest.elapsed > 55 ? 'Done' : harvest.elapsed >= 16 ? 'Active' : 'Upcoming', task: 'Jeevamrut 200 L/acre + weekly leaf scan' },
    { stage: 'Flowering / Boll / Panicle', window: 'Day 56 – 95', status: harvest.elapsed > 95 ? 'Done' : harvest.elapsed >= 56 ? 'Active' : 'Upcoming', task: 'Potash + Boron foliar & pest monitoring' },
    { stage: 'Maturity & Harvest', window: `Day 96 – ${harvest.totalDays}`, status: harvest.elapsed >= 96 ? 'Active' : 'Upcoming', task: `Expected Harvest: ${harvest.expectedHarvest}` },
  ];

  const currentAssistantThread =
    (activeAssistantThread?.cropName === crop.name ? activeAssistantThread : null) ||
    assistantThreads.find((th) => th.cropName === crop.name) ||
    activeAssistantThread ||
    null;

  const displayedAssistantMsgs =
    currentAssistantThread?.messages?.length > 0
      ? currentAssistantThread.messages
      : [
          {
            id: 'welcome-crop',
            sender: 'ai',
            text: `Namaste! Ask me anything about your ${crop.name} crop — leaf spots, pests, organic sprays, weather safety, or harvest time.`,
            tag: `${crop.name} Helper`,
          },
        ];

  const handleCropChat = async (text, { fromVoice = false } = {}) => {
    const clean = String(text || '').trim();
    if (!clean || chatTyping) return;
    setVoiceErr('');
    setShowAssistantHistory(false);
    setChatInput('');
    setChatTyping(true);

    const weatherNote = liveWeather?.current
      ? `Temp ${liveWeather.current.temp}°C, Humidity ${liveWeather.current.humidity}%, Wind ${liveWeather.current.wind} km/h`
      : null;

    try {
      const res = await sendAssistantMessage({
        text: clean,
        crop: crop.name,
        weatherSummary: weatherNote,
        threadId: currentAssistantThread?.id || null,
      });
      if (fromVoice && res?.text) speak(res.text);
    } finally {
      setChatTyping(false);
    }
  };

  const handleNewCropChat = () => {
    createAssistantThread(crop.name);
    setShowAssistantHistory(false);
    setVoiceErr('');
  };

  const handleVoice = () => {
    setVoiceErr('');
    setListening(true);
    startVoiceInput(
      (txt) => { setListening(false); handleCropChat(txt, { fromVoice: true }); },
      (errMsg) => {
        setListening(false);
        if (errMsg && errMsg !== 'cancelled') {
          setVoiceErr(errMsg);
        }
      }
    );
  };

  const media = getCropMedia(crop.name);
  const recentActivities = (crop.treatments || []).slice(0, 4);

  return (
    <Container fluid="xl" className="py-3 py-md-4 px-3 px-md-4 fm-animate-in">
      {/* Full-Bleed Rounded Crop Intelligence Hero Header */}
      <div className="fm-crop-hero mb-4 shadow-sm" style={{ backgroundImage: `url(${media.image})` }}>
        <div className="fm-crop-hero-scrim p-3 p-md-4 d-flex flex-column justify-content-between text-white">
          <div className="d-flex justify-content-between align-items-center gap-2">
            <Button
              variant="light"
              size="sm"
              className="rounded-circle p-2 border-0 shadow-sm d-inline-flex align-items-center justify-content-center"
              style={{ width: 40, height: 40 }}
              onClick={() => navigate('/dashboard')}
              aria-label="Back to dashboard"
            >
              <ArrowLeft size={18} />
            </Button>
            <div className="d-flex gap-2">
              <Button
                variant="light"
                size="sm"
                className="rounded-circle p-2 border-0 shadow-sm d-inline-flex align-items-center justify-content-center"
                style={{ width: 40, height: 40 }}
                aria-label="Read Crop Status"
                onClick={() => speak(`${crop.name} is in ${harvest.stage} stage. Health score ${crop.healthScore != null ? `${crop.healthScore} percent` : 'not assessed'}. Expected harvest ${harvest.expectedHarvest}.`)}
              >
                <Volume2 size={17} />
              </Button>
              <Button
                variant="light"
                size="sm"
                className="rounded-circle p-2 border-0 shadow-sm d-inline-flex align-items-center justify-content-center"
                style={{ width: 40, height: 40 }}
                aria-label="Edit Crop"
                onClick={() => {
                  setEditForm({ name: crop.name, variety: crop.variety || '', sowingDate: crop.sowingDate || '', area: crop.area || '' });
                  setShowEditModal(true);
                }}
              >
                <Edit3 size={16} />
              </Button>
              <Button
                variant="danger"
                size="sm"
                className="rounded-circle p-2 border-0 shadow-sm d-inline-flex align-items-center justify-content-center"
                style={{ width: 40, height: 40 }}
                aria-label="Delete Crop"
                onClick={() => setShowDeleteModal(true)}
              >
                <Trash2 size={16} />
              </Button>
            </div>
          </div>

          <div className="mt-4">
            <div className="small text-white text-opacity-75 fw-semibold mb-1">
              {farm?.name} • {crop.area} • {farm?.soilType} (pH {farm?.soilPH})
            </div>
            <h1 className="fm-display h2 fw-bold text-white mb-0">{crop.name}</h1>
            <div className="small text-white text-opacity-90 mb-3">
              {crop.variety || 'Standard variety'}
            </div>
            <div className="d-flex flex-wrap gap-2 small">
              <span className="badge bg-white text-dark rounded-pill px-3 py-2 d-inline-flex align-items-center gap-1 fw-semibold">
                <Calendar size={13} /> Sown: {crop.sowingDate || 'Not set'}
              </span>
              <span className="badge bg-white text-dark rounded-pill px-3 py-2 d-inline-flex align-items-center gap-1 fw-semibold">
                <Clock size={13} /> {harvest.elapsed} Days
              </span>
              <span className="badge fm-badge-lime rounded-pill px-3 py-2 d-inline-flex align-items-center gap-1">
                <Sprout size={13} /> Growth Stage: {harvest.stage}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Crop Intelligence Pill Tabs */}
      <Nav variant="pills" className="gap-2 mb-4 flex-nowrap overflow-auto pb-1">
        {[
          { id: 'overview', label: 'Overview' },
          { id: 'growth', label: 'Growth' },
          { id: 'diagnosis', label: 'Disease Detection' },
          { id: 'history', label: 'History' },
          { id: 'calendar', label: 'Harvest Planner' },
          { id: 'weather', label: 'Weather Advisory' },
          { id: 'assistant', label: `${crop.name} AI Assistant` },
        ].map((item) => (
          <Nav.Item key={item.id}>
            <Nav.Link
              as="button"
              type="button"
              active={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`fm-pill-tab ${tab === item.id ? 'active' : ''}`}
            >
              {item.label}
            </Nav.Link>
          </Nav.Item>
        ))}
      </Nav>

      {/* 1. Overview (2x2 Statistic Tiles + Real Recent Activity) */}
      {tab === 'overview' && (
        <div className="d-flex flex-column gap-4">
          <Row className="g-3">
            <Col xs={6} md={3}>
              <div className="fm-pale-card p-3 h-100">
                <div className="d-flex align-items-center gap-2 small fw-semibold mb-1" style={{ color: 'var(--fm-secondary)' }}>
                  <Activity size={16} /> Crop Health
                </div>
                <div className="fm-display h5 fw-bold mb-0" style={{ color: 'var(--fm-primary)' }}>
                  {crop.healthScore != null ? `${crop.healthScore}%` : 'Not assessed'}
                </div>
                <div style={{ fontSize: 12, color: 'var(--fm-text-muted)' }}>
                  {crop.scans?.length ? `${crop.scans.length} scan(s) logged` : 'Run a leaf scan'}
                </div>
              </div>
            </Col>
            <Col xs={6} md={3}>
              <div className="fm-card p-3 h-100">
                <div className="d-flex align-items-center gap-2 small fw-semibold mb-1" style={{ color: 'var(--fm-text-muted)' }}>
                  <TrendingUp size={16} style={{ color: 'var(--fm-secondary)' }} /> Growth
                </div>
                <div className="fm-display h5 fw-bold mb-0">{harvest.elapsed} Days</div>
                <div style={{ fontSize: 12, color: 'var(--fm-text-muted)' }}>
                  {harvest.progressPct}% lifecycle
                </div>
              </div>
            </Col>
            <Col xs={6} md={3}>
              <div className="fm-card p-3 h-100">
                <div className="d-flex align-items-center gap-2 small fw-semibold mb-1" style={{ color: 'var(--fm-text-muted)' }}>
                  <Sprout size={16} style={{ color: 'var(--fm-secondary)' }} /> Growth Stage
                </div>
                <div className="fm-display h6 fw-bold mb-0">{harvest.stage}</div>
                <div style={{ fontSize: 12, color: 'var(--fm-text-muted)' }}>Current stage</div>
              </div>
            </Col>
            <Col xs={6} md={3}>
              <div className="fm-card p-3 h-100">
                <div className="d-flex align-items-center gap-2 small fw-semibold mb-1" style={{ color: 'var(--fm-text-muted)' }}>
                  <Calendar size={16} style={{ color: 'var(--fm-secondary)' }} /> Expected Harvest
                </div>
                <div className="fm-display h6 fw-bold mb-0">{harvest.expectedHarvest}</div>
                <div style={{ fontSize: 12, color: 'var(--fm-text-muted)' }}>
                  {harvest.daysLeft != null ? `${harvest.daysLeft} days left` : 'Set sowing date'}
                </div>
              </div>
            </Col>
          </Row>

          {/* Recent Activity Timeline */}
          <Card className="fm-card border-0">
            <Card.Body className="p-4">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <h2 className="h6 fw-bold mb-0">Recent Activity</h2>
                <Button size="sm" variant="link" className="p-0 fw-semibold text-decoration-none" style={{ color: 'var(--fm-secondary)' }} onClick={() => setTab('history')}>
                  View All <ArrowRight size={14} />
                </Button>
              </div>
              {recentActivities.length === 0 ? (
                <div className="p-3 rounded-3 small text-center" style={{ backgroundColor: 'var(--fm-bg)', color: 'var(--fm-text-muted)' }}>
                  No activities or scans logged for this crop yet. Use the Disease Detection tab to scan leaves and record real treatment updates.
                </div>
              ) : (
                <div className="d-flex flex-column gap-2">
                  {recentActivities.map((tr) => (
                    <div key={tr.id} className="p-3 rounded-3 border d-flex justify-content-between align-items-center gap-2">
                      <div className="d-flex align-items-center gap-3">
                        <span className="rounded-circle d-inline-flex align-items-center justify-content-center" style={{ width: 32, height: 32, backgroundColor: 'var(--fm-lime)', color: 'var(--fm-dark)' }}>
                          <CheckCircle2 size={16} />
                        </span>
                        <div>
                          <div className="small fw-bold">{tr.product}</div>
                          <div style={{ fontSize: 12, color: 'var(--fm-text-muted)' }}>{tr.target} • {tr.date}</div>
                        </div>
                      </div>
                      <Badge pill className="fm-badge-fresh">{tr.kind}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card.Body>
          </Card>
        </div>
      )}

      {/* 2. Growth Tracking (Real Observations & Recorded Scans Only) */}
      {tab === 'growth' && (
        <Row className="g-4">
          <Col lg={8}>
            <Card className="fm-card border-0 h-100">
              <Card.Body className="p-4">
                <h2 className="h6 fw-bold mb-3 d-flex align-items-center gap-2">
                  <Sprout size={18} style={{ color: 'var(--fm-secondary)' }} /> Recorded Crop Health &amp; Severity Trend
                </h2>
                {growthData.length === 0 ? (
                  <div className="p-4 rounded-4 text-center" style={{ backgroundColor: 'var(--fm-bg)' }}>
                    <div className="fw-bold small mb-1">No recorded scans yet</div>
                    <p className="small mb-3" style={{ color: 'var(--fm-text-muted)' }}>
                      FarmMind only charts real leaf scan and growth observations (no synthetic curves). Run your first scan to begin tracking.
                    </p>
                    <Button size="sm" className="btn-fm-lime" onClick={() => setTab('diagnosis')}>
                      Open Disease Detection →
                    </Button>
                  </div>
                ) : (
                  <div style={{ height: 260 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={growthData}>
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Line type="monotone" dataKey="health" name="Health Score" stroke="#244C35" strokeWidth={3} dot={{ fill: '#75E957', r: 4 }} />
                        <Line type="monotone" dataKey="severity" name="Severity %" stroke="#E5A94B" strokeWidth={2} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Card.Body>
            </Card>
          </Col>
          <Col lg={4}>
            <Card className="fm-card border-0 h-100">
              <Card.Body className="p-4 d-flex flex-column gap-3 small">
                <h2 className="h6 fw-bold mb-0">Lifecycle Telemetry</h2>
                <div className="p-3 rounded-4" style={{ backgroundColor: 'var(--fm-pale)' }}>
                  <div style={{ color: 'var(--fm-text-muted)' }}>Health Score</div>
                  <div className="h3 fw-bold mb-0" style={{ color: 'var(--fm-primary)' }}>
                    {crop.healthScore != null ? `${crop.healthScore}/100` : 'Not assessed'}
                  </div>
                </div>
                <div>
                  <div className="d-flex justify-content-between mb-1">
                    <span>Lifecycle Progress</span>
                    <strong>{harvest.progressPct}%</strong>
                  </div>
                  <ProgressBar now={harvest.progressPct} variant="success" style={{ height: 8 }} />
                </div>
                <div className="d-flex justify-content-between border-bottom pb-2"><span>Sowing Date</span><strong>{crop.sowingDate || 'Not set'}</strong></div>
                <div className="d-flex justify-content-between border-bottom pb-2"><span>Current Stage</span><strong>{harvest.stage}</strong></div>
                <div className="d-flex justify-content-between"><span>Recorded Scans</span><strong>{crop.scans?.length || 0}</strong></div>
              </Card.Body>
            </Card>
          </Col>
        </Row>
      )}

      {/* 3. AI Disease Detection */}
      {tab === 'diagnosis' && <DiseaseDetection cropId={crop.id} defaultCrop={crop.name} />}

      {/* 4. Treatment History */}
      {tab === 'history' && (
        <Card className="fm-card border-0">
          <Card.Body className="p-4">
            <h3 className="h6 fw-bold mb-3 d-flex align-items-center gap-2">
              <Pill size={18} style={{ color: 'var(--fm-primary)' }} /> {crop.name} Treatment &amp; Activity History
            </h3>
            {(crop.treatments || []).length === 0 ? (
              <div className="p-4 rounded-3 text-center small" style={{ backgroundColor: 'var(--fm-bg)', color: 'var(--fm-text-muted)' }}>
                No treatments logged yet. Scan a leaf in Disease Detection to build this timeline.
              </div>
            ) : (
              <div className="d-flex flex-column gap-2">
                {(crop.treatments || []).map((tr) => (
                  <div key={tr.id} className="p-3 rounded-3 border d-flex flex-wrap justify-content-between align-items-center gap-2">
                    <div>
                      <div className="small fw-bold">{tr.product}</div>
                      <div style={{ fontSize: 12, color: 'var(--fm-text-muted)' }}>{tr.target} • {tr.date}</div>
                    </div>
                    <Badge pill className="fm-badge-lime">{tr.kind} • {tr.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card.Body>
        </Card>
      )}

      {/* 8 & 10. Crop Calendar & Harvest Information */}
      {tab === 'calendar' && (
        <Row className="g-4">
          <Col lg={7}>
            <Card className="fm-card border-0 h-100">
              <Card.Body className="p-4">
                <h3 className="h6 fw-bold mb-3 d-flex align-items-center gap-2">
                  <Calendar size={18} style={{ color: 'var(--fm-primary)' }} /> Crop Calendar
                </h3>
                <div className="d-flex flex-column gap-2">
                  {calendarMilestones.map((m) => (
                    <div key={m.stage} className="p-3 rounded-3 border d-flex justify-content-between align-items-start gap-2">
                      <div>
                        <div className="small fw-bold">{m.stage} <span className="fw-normal text-muted">({m.window})</span></div>
                        <div className="small" style={{ color: 'var(--fm-text-muted)' }}>{m.task}</div>
                      </div>
                      <Badge pill className={m.status === 'Done' ? 'fm-badge-fresh' : m.status === 'Active' ? 'fm-badge-gold' : 'bg-secondary'}>
                        {m.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              </Card.Body>
            </Card>
          </Col>
          <Col lg={5}>
            <Card className="fm-surface-cream border-0 rounded-4 h-100">
              <Card.Body className="p-4 d-flex flex-column gap-2">
                <h3 className="h6 fw-bold">Harvest Prediction</h3>
                <div className="h4 fw-bold" style={{ color: 'var(--fm-primary)' }}>{harvest.expectedHarvest}</div>
                <p className="small mb-0" style={{ color: 'var(--fm-text-muted)' }}>
                  Estimated {harvest.daysLeft} days remaining based on sowing date ({crop.sowingDate}) and standard {crop.name} duration ({harvest.totalDays} days).
                </p>
              </Card.Body>
            </Card>
          </Col>
        </Row>
      )}

      {/* 9. Weather Advisory (Live Open-Meteo) */}
      {tab === 'weather' && (
        <Card className="fm-card border-0">
          <Card.Body className="p-4 d-flex flex-column gap-3">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
              <h3 className="h6 fw-bold d-flex align-items-center gap-2 mb-0">
                <AlertTriangle size={18} className="text-warning" /> Weather Side-Effects on {crop.name}
              </h3>
              {liveWeather && <Badge pill className="fm-badge-fresh">{liveWeather.source}</Badge>}
            </div>

            {liveWeather ? (
              <>
                <div className="p-3 rounded-3 border small" style={{ backgroundColor: 'var(--fm-bg)' }}>
                  <strong>{liveWeather.location}:</strong> {liveWeather.current.temp}°C • Humidity {liveWeather.current.humidity}% • Wind {liveWeather.current.wind} km/h • Today Rain: {liveWeather.daily?.[0]?.rainProb}% ({liveWeather.daily?.[0]?.rainMm} mm) • Spray: <strong>{liveWeather.daily?.[0]?.spray}</strong>
                </div>
                {computeCropWeatherAdvisory(crop.name, liveWeather.current, liveWeather.daily?.[0]).map((adv) => (
                  <Alert key={adv.title} variant={adv.level} className="mb-0 small">
                    <strong>{adv.title}:</strong> {adv.detail}
                  </Alert>
                ))}
              </>
            ) : (
              <Alert variant="secondary" className="mb-0 small">
                {weatherErr || 'Loading live Open-Meteo forecast for your farm location...'}
              </Alert>
            )}
          </Card.Body>
        </Card>
      )}

      {/* 11. Conversational Crop-Specific AI Assistant with Saved Multi-Chat History */}
      {tab === 'assistant' && (
        <Card className="fm-card border-0 overflow-hidden">
          <Card.Header className="text-white d-flex flex-wrap justify-content-between align-items-center gap-2 py-3 px-3 px-md-4" style={{ backgroundColor: 'var(--fm-primary)' }}>
            <div className="d-flex align-items-center gap-2 min-w-0">
              <Bot size={18} className="flex-shrink-0" />
              <div className="min-w-0">
                <div className="fw-bold small text-truncate">
                  {showAssistantHistory
                    ? `Saved Chats (${assistantThreads.length})`
                    : (currentAssistantThread?.title && currentAssistantThread.title !== 'New Chat'
                        ? currentAssistantThread.title
                        : `${crop.name}${crop.variety ? ` (${crop.variety})` : ''} • Conversational Assistant`)}
                </div>
                <div style={{ fontSize: 11 }} className="opacity-75">
                  Auto-saved across sessions
                </div>
              </div>
            </div>
            <div className="d-flex flex-wrap align-items-center gap-2">
              <Badge pill className={sync?.backendConnected ? 'fm-badge-lime' : 'bg-light text-dark'}>
                {sync?.backendConnected ? 'AI Connected' : 'Offline KB'}
              </Badge>
              <Button
                size="sm"
                variant={showAssistantHistory ? 'light' : 'outline-light'}
                onClick={() => setShowAssistantHistory((v) => !v)}
                className="d-inline-flex align-items-center gap-1 fw-semibold"
              >
                <History size={13} /> Saved Chats ({assistantThreads.length})
              </Button>
              <Button
                size="sm"
                variant="outline-light"
                onClick={handleNewCropChat}
                className="d-inline-flex align-items-center gap-1"
              >
                <Plus size={13} /> New Chat
              </Button>
              <Button
                size="sm"
                className="btn-fm-lime py-1 px-2"
                style={{ minHeight: 30, fontSize: 12 }}
                onClick={() => navigate(`/ai-doctor?cropId=${encodeURIComponent(crop.id)}`)}
              >
                Saved Scan &amp; Photo Monitor →
              </Button>
            </div>
          </Card.Header>

          {showAssistantHistory ? (
            <Card.Body className="p-3 p-md-4 d-flex flex-column gap-2" style={{ backgroundColor: '#F8F7F1', height: 340, overflowY: 'auto' }}>
              <Button
                size="sm"
                className="btn-fm-lime d-inline-flex align-items-center justify-content-center gap-1 fw-bold align-self-start"
                onClick={handleNewCropChat}
              >
                <Plus size={14} /> Start New {crop.name} Chat
              </Button>
              {assistantThreads.length === 0 ? (
                <div className="p-4 rounded-3 bg-white border text-center small" style={{ color: 'var(--fm-text-muted)' }}>
                  No saved chats yet. Ask a question to save your first conversation automatically.
                </div>
              ) : (
                assistantThreads.map((th) => {
                  const isActive = currentAssistantThread?.id === th.id;
                  const lastMsg = th.messages?.[th.messages.length - 1];
                  return (
                    <div
                      key={th.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        selectAssistantThread(th.id);
                        setShowAssistantHistory(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          selectAssistantThread(th.id);
                          setShowAssistantHistory(false);
                        }
                      }}
                      className={`p-3 rounded-4 border bg-white d-flex justify-content-between align-items-start gap-2 ${
                        isActive ? 'border-success border-2' : ''
                      }`}
                      style={{ cursor: 'pointer' }}
                    >
                      <div className="min-w-0 flex-grow-1">
                        <div className="d-flex align-items-center gap-2 mb-1">
                          <MessageSquare size={14} style={{ color: 'var(--fm-primary)' }} />
                          <span className="small fw-bold text-truncate">{th.title || 'New Chat'}</span>
                        </div>
                        <div className="small text-truncate" style={{ color: 'var(--fm-text-muted)' }}>
                          {lastMsg?.text || 'Empty conversation'}
                        </div>
                        <div className="d-flex align-items-center gap-2 mt-1" style={{ fontSize: 11, color: 'var(--fm-text-muted)' }}>
                          <Badge pill className="fm-badge-fresh">{th.cropName || crop.name}</Badge>
                          <span>{th.messages?.length || 0} msgs</span>
                          <span>{String(th.updatedAt || '').slice(0, 10)}</span>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="link"
                        className="text-danger p-1 flex-shrink-0"
                        aria-label="Delete saved chat"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteAssistantThread(th.id);
                        }}
                      >
                        <Trash2 size={15} />
                      </Button>
                    </div>
                  );
                })
              )}
            </Card.Body>
          ) : (
            <Card.Body className="p-3 p-md-4" style={{ backgroundColor: '#F8F7F1', height: 340, overflowY: 'auto' }}>
              <div className="d-flex flex-column gap-3">
                {displayedAssistantMsgs.map((m, idx) => (
                  <div
                    key={m.id || idx}
                    className={`p-3 rounded-4 small ${m.sender === 'ai' ? 'bg-white border align-self-start' : 'text-white align-self-end'}`}
                    style={{
                      maxWidth: '82%',
                      backgroundColor: m.sender === 'user' ? 'var(--fm-primary)' : undefined,
                    }}
                  >
                    <div>{m.text}</div>
                    {m.sender === 'ai' && (
                      <div className="mt-2 pt-1 border-top d-flex justify-content-between align-items-center gap-2">
                        <Badge pill className="fm-badge-fresh" style={{ fontSize: 10 }}>
                          <Leaf size={10} className="me-1" />{m.tag || `${crop.name} Helper`}
                        </Badge>
                        <Button
                          variant="link"
                          size="sm"
                          className="p-0 text-decoration-none fw-semibold"
                          style={{ fontSize: 11, color: 'var(--fm-primary)' }}
                          onClick={() => speak(m.text)}
                        >
                          <Volume2 size={12} className="me-1" />{t('readAloud')}
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
                {chatTyping && (
                  <div className="align-self-start bg-white border rounded-4 px-3 py-2 small d-inline-flex align-items-center gap-2">
                    <Spinner size="sm" animation="grow" /> Thinking...
                  </div>
                )}
              </div>
            </Card.Body>
          )}

          <div className="bg-white border-top px-3 py-2 d-flex gap-2 overflow-auto">
            {[`${crop.name} leaf spots`, 'Best time to harvest', 'Weather safe to spray', 'Natural neem spray'].map((q) => (
              <Button key={q} size="sm" variant="outline-success" className="rounded-pill text-nowrap" onClick={() => handleCropChat(q)}>
                {q}
              </Button>
            ))}
          </div>

          <Card.Footer className="bg-white border-top p-3">
            {voiceErr && (
              <div className="text-danger small mb-2">{voiceErr}</div>
            )}
            <div className="d-flex gap-2">
              <Button variant={listening ? 'danger' : 'outline-secondary'} onClick={handleVoice} aria-label="Voice input">
                <Mic size={16} />
              </Button>
              <Form.Control
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleCropChat(chatInput)}
                placeholder={`Ask a follow-up about ${crop.name}...`}
              />
              <Button className="btn-fm-primary" disabled={chatTyping || !chatInput.trim()} onClick={() => handleCropChat(chatInput)} aria-label="Send message">
                <Send size={16} />
              </Button>
            </div>
          </Card.Footer>
        </Card>
      )}
      {/* Edit & Delete Modals */}
      <Modal show={showEditModal} onHide={() => setShowEditModal(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title className="h5 fw-bold">Edit {crop.name} Profile</Modal.Title>
        </Modal.Header>
        <Form
          onSubmit={(e) => {
            e.preventDefault();
            updateCrop(crop.id, editForm);
            setShowEditModal(false);
          }}
        >
          <Modal.Body>
            <Form.Group className="mb-3">
              <Form.Label className="small fw-semibold">Crop</Form.Label>
              <Form.Select value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}>
                <option value="Cotton">Cotton</option>
                <option value="Maize">Maize</option>
                <option value="Rice">Rice (Paddy)</option>
              </Form.Select>
            </Form.Group>
            <Form.Group className="mb-3">
              <Form.Label className="small fw-semibold">Variety</Form.Label>
              <Form.Control value={editForm.variety} onChange={(e) => setEditForm({ ...editForm, variety: e.target.value })} />
            </Form.Group>
            <Row className="g-2">
              <Col sm={6}>
                <Form.Label className="small fw-semibold">Sowing Date</Form.Label>
                <Form.Control type="date" value={editForm.sowingDate} onChange={(e) => setEditForm({ ...editForm, sowingDate: e.target.value })} />
              </Col>
              <Col sm={6}>
                <Form.Label className="small fw-semibold">Area</Form.Label>
                <Form.Control value={editForm.area} onChange={(e) => setEditForm({ ...editForm, area: e.target.value })} />
              </Col>
            </Row>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={() => setShowEditModal(false)}>Cancel</Button>
            <Button type="submit" className="btn-fm-primary">Save Changes</Button>
          </Modal.Footer>
        </Form>
      </Modal>

      <Modal show={showDeleteModal} onHide={() => setShowDeleteModal(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title className="h5 fw-bold text-danger">Delete Crop Profile?</Modal.Title>
        </Modal.Header>
        <Modal.Body className="small">
          Delete <strong>{crop.name}</strong> ({crop.variety || 'Standard'}) from <strong>{farm?.name}</strong>? This removes {crop.scans?.length || 0} scan(s) and {crop.treatments?.length || 0} treatment record(s).
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowDeleteModal(false)}>Cancel</Button>
          <Button
            variant="danger"
            onClick={() => {
              deleteCrop(crop.id);
              setShowDeleteModal(false);
              navigate('/dashboard');
            }}
          >
            Delete Crop
          </Button>
        </Modal.Footer>
      </Modal>
    </Container>
  );
};

export default CropProfilePage;
