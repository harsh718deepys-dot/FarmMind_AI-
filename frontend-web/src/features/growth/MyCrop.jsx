import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Container, Row, Col, Card, Button, Form, Badge } from 'react-bootstrap';
import {
  Sprout, Calendar, FlaskConical, RefreshCw, CheckCircle2, Volume2, ArrowRight, Search
} from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useFarmMind } from '../../context/FarmMindContext';
import { getCropMedia } from '../../data/cropMedia';

const ROTATION_SUGGESTIONS = {
  Cotton: [
    { crop: 'Chickpea (Gram)', benefit: 'Fixes 30–40 kg/ha Nitrogen & breaks Cotton Bacterial Blight cycle.' },
    { crop: 'Soybean', benefit: 'Improves black soil organic matter and reduces sucking pest carryover.' },
  ],
  Maize: [
    { crop: 'Groundnut', benefit: 'Restores soil nitrogen after heavy-feeding Maize and suppresses Rust.' },
    { crop: 'Mustard / Moong', benefit: 'Short-duration Rabi crop that breaks Gray Leaf Spot residue cycle.' },
  ],
  Rice: [
    { crop: 'Black Gram (Urad)', benefit: 'Utilizes residual paddy moisture and enriches soil nitrogen naturally.' },
    { crop: 'Lentil / Chickpea', benefit: 'Breaks Rice Blast & Stem Borer lifecycle while boosting farmer income.' },
  ],
};

const MyCrop = () => {
  const navigate = useNavigate();
  const { activeFarm, activeCrop, profile, updateProfile, scans, getHarvestInfo, speak } = useFarmMind();
  const crops = activeFarm?.crops || [];
  const harvest = getHarvestInfo(activeCrop);

  const [cropSearch, setCropSearch] = useState('');
  const [soilEdit, setSoilEdit] = useState(false);
  const [soilForm, setSoilForm] = useState({
    soilType: profile.soilType,
    soilPH: profile.soilPH ?? 6.8,
    nitrogen: profile.nitrogen,
    phosphorus: profile.phosphorus,
    potassium: profile.potassium,
  });

  const growthData = [...scans]
    .reverse()
    .map((s, idx) => ({ name: s.date || `Scan ${idx + 1}`, health: s.healthScore, severity: s.severity }));

  const filteredCrops = crops.filter((c) => {
    const q = cropSearch.trim().toLowerCase();
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || (c.variety || '').toLowerCase().includes(q);
  });

  const calendarMilestones = [
    { stage: 'Sowing & Basal Dose', window: 'Day 1 – 15', status: harvest.elapsed > 15 ? 'Done' : 'Active', task: 'Seed treatment + Vermicompost 500 kg/acre' },
    { stage: 'Vegetative Growth', window: 'Day 16 – 55', status: harvest.elapsed > 55 ? 'Done' : harvest.elapsed >= 16 ? 'Active' : 'Upcoming', task: 'Jeevamrut 200 L/acre + weekly leaf scan' },
    { stage: 'Flowering / Boll / Panicle', window: 'Day 56 – 95', status: harvest.elapsed > 95 ? 'Done' : harvest.elapsed >= 56 ? 'Active' : 'Upcoming', task: 'Potash + Boron foliar & pest monitoring' },
    { stage: 'Maturity & Harvest', window: `Day 96 – ${harvest.totalDays}`, status: harvest.elapsed >= 96 ? 'Active' : 'Upcoming', task: `Expected Harvest: ${harvest.expectedHarvest}` },
  ];

  const handleSoilSave = (e) => {
    e.preventDefault();
    updateProfile(soilForm);
    setSoilEdit(false);
  };

  return (
    <Container fluid="xl" className="py-3 py-md-4 px-3 px-md-4 fm-animate-in">
      {/* Screen 3: My Crops Header & Search */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
        <div>
          <h1 className="fm-display h3 fw-bold mb-0" style={{ color: 'var(--fm-dark)' }}>My Crops</h1>
          <div className="small" style={{ color: 'var(--fm-text-muted)' }}>
            {crops.length} {crops.length === 1 ? 'Crop' : 'Crops'} • {activeFarm?.area || 'Not set'} ({activeFarm?.name || 'Farm'})
          </div>
        </div>
        <div className="d-flex align-items-center gap-2">
          <div className="position-relative">
            <Search size={15} className="position-absolute top-50 translate-middle-y ms-3 text-muted" />
            <Form.Control
              size="sm"
              value={cropSearch}
              onChange={(e) => setCropSearch(e.target.value)}
              placeholder="Search crops..."
              className="ps-5 rounded-pill"
              style={{ width: 170 }}
            />
          </div>
          <Button
            size="sm"
            className="btn-fm-secondary py-1 px-3 d-inline-flex align-items-center gap-1"
            style={{ minHeight: 36 }}
            onClick={() => speak(`${activeCrop.name} is in ${harvest.stage} stage. Health score is ${activeCrop.healthScore != null ? activeCrop.healthScore : 'not assessed'}.`)}
          >
            <Volume2 size={15} /> Read
          </Button>
        </div>
      </div>

      {/* Contrasting Crop Stack */}
      <Row className="g-3 mb-4">
        {filteredCrops.map((c) => {
          const h = getHarvestInfo(c);
          const media = getCropMedia(c.name);
          const mutedStyle = media.isDark ? { color: 'rgba(255,255,255,0.72)' } : { color: 'var(--fm-text-muted)' };
          return (
            <Col md={6} lg={4} key={c.id}>
              <div
                className={`fm-crop-card ${media.cardClass} p-3 h-100 d-flex align-items-center gap-3`}
                onClick={() => navigate(`/crops/${c.id}`)}
              >
                <img src={media.image} alt={c.name} className="fm-crop-thumb" />
                <div className="flex-grow-1 min-w-0">
                  <div className="d-flex justify-content-between align-items-start gap-2 mb-1">
                    <div>
                      <h2 className="h5 fw-bold mb-0">{c.name}</h2>
                      <div className="small text-truncate" style={mutedStyle}>{c.variety || 'Standard variety'}</div>
                    </div>
                    <span className={`badge rounded-pill ${media.isDark ? 'fm-badge-lime' : 'fm-badge-fresh'}`}>
                      {h.stage}
                    </span>
                  </div>
                  <div className="small mb-2" style={mutedStyle}>
                    {c.area} • {h.elapsed} Days • Health: <strong>{c.healthScore != null ? `${c.healthScore}%` : 'Not assessed'}</strong>
                  </div>
                  <div className="d-flex justify-content-end">
                    <span
                      className="rounded-circle d-inline-flex align-items-center justify-content-center"
                      style={{
                        width: 34,
                        height: 34,
                        backgroundColor: media.isDark ? 'var(--fm-lime)' : 'var(--fm-primary)',
                        color: media.isDark ? 'var(--fm-dark)' : '#FFFFFF',
                      }}
                    >
                      <ArrowRight size={15} />
                    </span>
                  </div>
                </div>
              </div>
            </Col>
          );
        })}
      </Row>

      <Row className="g-4 mb-4">
        <Col lg={8}>
          <Card className="fm-card border-0 h-100">
            <Card.Body className="p-4">
              <h2 className="h6 fw-bold mb-3 d-flex align-items-center gap-2">
                <Sprout size={18} style={{ color: 'var(--fm-primary)' }} /> Growth Tracking &amp; Leaf Health ({activeCrop.name})
              </h2>
              {growthData.length === 0 ? (
                <div className="p-4 rounded-4 text-center" style={{ backgroundColor: 'var(--fm-bg)' }}>
                  <div className="fw-bold small mb-1">No recorded leaf scans yet</div>
                  <p className="small mb-3" style={{ color: 'var(--fm-text-muted)' }}>
                    Charts reflect real leaf scan assessments only. Capture your first scan to build your growth and health timeline.
                  </p>
                  <Button size="sm" className="btn-fm-lime" onClick={() => navigate('/disease-detection')}>
                    Open AI Scanner →
                  </Button>
                </div>
              ) : (
                <div style={{ height: 240 }}>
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
            <Card.Body className="p-4">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <h2 className="h6 fw-bold mb-0 d-flex align-items-center gap-2">
                  <FlaskConical size={18} className="text-warning" /> Soil Health
                </h2>
                <Button size="sm" variant="link" className="p-0 fw-bold text-decoration-none" onClick={() => setSoilEdit((v) => !v)}>
                  {soilEdit ? 'Cancel' : 'Edit'}
                </Button>
              </div>

              {soilEdit ? (
                <Form onSubmit={handleSoilSave} className="d-flex flex-column gap-2">
                  <Form.Control size="sm" value={soilForm.soilType} onChange={(e) => setSoilForm({ ...soilForm, soilType: e.target.value })} placeholder="Soil Type" />
                  <Form.Control size="sm" type="number" step="0.1" value={soilForm.soilPH} onChange={(e) => setSoilForm({ ...soilForm, soilPH: Number(e.target.value) })} placeholder="Soil pH" />
                  <Form.Control size="sm" value={soilForm.nitrogen} onChange={(e) => setSoilForm({ ...soilForm, nitrogen: e.target.value })} placeholder="Nitrogen" />
                  <Button type="submit" size="sm" className="btn-fm-primary">Save Soil Data</Button>
                </Form>
              ) : (
                <div className="d-flex flex-column gap-2 small">
                  <div className="p-2 rounded-3 border d-flex justify-content-between"><span>Soil Type</span><strong>{profile.soilType || 'Not set'}</strong></div>
                  <div className="p-2 rounded-3 border d-flex justify-content-between"><span>Soil pH</span><strong>{profile.soilPH ?? 'Not set'}</strong></div>
                  <div className="p-2 rounded-3 border d-flex justify-content-between"><span>Nitrogen (N)</span><strong>{profile.nitrogen}</strong></div>
                  <div className="p-2 rounded-3 border d-flex justify-content-between"><span>Phosphorus (P)</span><strong>{profile.phosphorus}</strong></div>
                  <div className="p-2 rounded-3 border d-flex justify-content-between"><span>Potassium (K)</span><strong>{profile.potassium}</strong></div>
                </div>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>

      <Row className="g-4">
        <Col lg={6}>
          <Card className="fm-card border-0 h-100">
            <Card.Body className="p-4">
              <h2 className="h6 fw-bold mb-3 d-flex align-items-center gap-2"><Calendar size={18} /> Crop Calendar</h2>
              <div className="d-flex flex-column gap-2">
                {calendarMilestones.map((m) => (
                  <div key={m.stage} className="p-3 rounded-3 border d-flex justify-content-between align-items-start gap-2">
                    <div>
                      <div className="small fw-bold">{m.stage} <span className="fw-normal text-muted">({m.window})</span></div>
                      <div className="small text-muted">{m.task}</div>
                    </div>
                    <Badge pill className={m.status === 'Done' ? 'fm-badge-lime' : m.status === 'Active' ? 'fm-badge-gold' : 'fm-badge-fresh'}>{m.status}</Badge>
                  </div>
                ))}
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col lg={6}>
          <Card className="fm-card border-0 h-100">
            <Card.Body className="p-4">
              <h2 className="h6 fw-bold mb-3 d-flex align-items-center gap-2"><RefreshCw size={18} /> Next-Season Crop Rotation</h2>
              <div className="d-flex flex-column gap-3">
                {(ROTATION_SUGGESTIONS[activeCrop.name] || ROTATION_SUGGESTIONS.Cotton).map((r) => (
                  <div key={r.crop} className="p-3 rounded-4" style={{ backgroundColor: 'var(--fm-pale)' }}>
                    <div className="small fw-bold d-flex align-items-center gap-1"><CheckCircle2 size={14} /> Rotate with: {r.crop}</div>
                    <div className="small text-muted mt-1">{r.benefit}</div>
                  </div>
                ))}
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
};

export default MyCrop;
