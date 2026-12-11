import React, { useState } from 'react';
import { Container, Row, Col, Card, Form, Badge } from 'react-bootstrap';
import { CheckCircle, Search, BookOpen, FlaskConical } from 'lucide-react';
import { KNOWLEDGE_BASE } from '../../data/farmData';
import { useFarmMind } from '../../context/FarmMindContext';
import { SectionHeader } from '../../components/ui/FarmUI';

const FERTILIZER_SCHEDULE = {
  Cotton: 'Basal: Vermicompost 500 kg + DAP 50 kg/acre | Flowering: Potash (MOP) 25 kg + Boron foliar 1 gm/L',
  Maize: 'Basal: NPK 12:32:16 (50 kg/acre) + Zinc Sulphate 10 kg/acre | Knee-High: Urea 30 kg/acre',
  Rice: 'Basal: DAP 40 kg + MOP 20 kg/acre | Tillering & Panicle: Split Urea 25 kg/acre + Silicon ash',
};

const BioKhaat = () => {
  const { activeCrop } = useFarmMind();
  const [selectedCrop, setSelectedCrop] = useState(activeCrop.name || 'Cotton');
  const [kbQuery, setKbQuery] = useState('');
  const [category, setCategory] = useState('All');

  const categories = ['All', ...new Set(KNOWLEDGE_BASE.map((k) => k.category))];
  const filteredKB = KNOWLEDGE_BASE.filter((k) => {
    const matchesCat = category === 'All' || k.category === category;
    const matchesText =
      k.title.toLowerCase().includes(kbQuery.toLowerCase()) ||
      k.body.toLowerCase().includes(kbQuery.toLowerCase());
    return matchesCat && matchesText;
  });

  return (
    <Container fluid="xl" className="py-4 px-3 px-md-4">
      <SectionHeader
        title="Farming Knowledge Base & Bio-Khaat"
        subtitle="Crop-specific fertilizer schedules, organic formulations, and offline farming guides"
      />

      <Card className="fm-card border-0 mb-4">
        <Card.Body className="p-4">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <h2 className="h6 fw-bold mb-0 d-flex align-items-center gap-2">
              <FlaskConical size={18} style={{ color: 'var(--fm-primary)' }} /> Crop-Specific Fertilizer Guidance
            </h2>
            <Form.Select value={selectedCrop} onChange={(e) => setSelectedCrop(e.target.value)} style={{ width: 170 }}>
              <option value="Cotton">Cotton</option>
              <option value="Maize">Maize</option>
              <option value="Rice">Rice (Paddy)</option>
            </Form.Select>
          </div>
          <div className="p-3 rounded-3 small" style={{ backgroundColor: '#EAF2DB' }}>
            <strong>{selectedCrop} Schedule:</strong> {FERTILIZER_SCHEDULE[selectedCrop]}
          </div>
        </Card.Body>
      </Card>

      <Row className="g-4 mb-4">
        <Col md={6}>
          <Card className="fm-surface-cream border-0 rounded-4 h-100">
            <Card.Body className="p-4">
              <h3 className="h6 fw-bold mb-2">Vermicompost • 500 kg/acre</h3>
              <p className="small mb-0 d-flex align-items-center gap-2">
                <CheckCircle size={15} style={{ color: 'var(--fm-secondary)' }} /> Improves soil aeration, water retention, and slow nutrient release.
              </p>
            </Card.Body>
          </Card>
        </Col>
        <Col md={6}>
          <Card className="fm-card border-0 h-100">
            <Card.Body className="p-4">
              <h3 className="h6 fw-bold mb-2">Jeevamrut • 200 Litres/acre</h3>
              <p className="small mb-0 d-flex align-items-center gap-2">
                <CheckCircle size={15} style={{ color: 'var(--fm-secondary)' }} /> Boosts beneficial soil microbes and helps correct yellowing leaves.
              </p>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      <Card className="fm-card border-0">
        <Card.Body className="p-4">
          <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
            <h2 className="h6 fw-bold mb-0 d-flex align-items-center gap-2">
              <BookOpen size={18} style={{ color: 'var(--fm-primary)' }} /> Offline Articles
            </h2>
            <div className="d-flex flex-wrap gap-2">
              <Form.Select value={category} onChange={(e) => setCategory(e.target.value)} style={{ width: 160 }} size="sm">
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </Form.Select>
              <div className="position-relative">
                <Search size={14} className="position-absolute top-50 translate-middle-y ms-2 text-muted" />
                <Form.Control size="sm" value={kbQuery} onChange={(e) => setKbQuery(e.target.value)} placeholder="Search articles..." className="ps-4" />
              </div>
            </div>
          </div>

          <Row className="g-3">
            {filteredKB.map((item) => (
              <Col md={6} key={item.id}>
                <Card className="h-100 border" style={{ backgroundColor: 'var(--fm-bg)' }}>
                  <Card.Body className="p-3">
                    <Badge pill className="fm-badge-fresh mb-2">{item.category}</Badge>
                    <h3 className="h6 fw-bold mb-1">{item.title}</h3>
                    <p className="small mb-0" style={{ color: 'var(--fm-text-muted)' }}>{item.body}</p>
                  </Card.Body>
                </Card>
              </Col>
            ))}
          </Row>
        </Card.Body>
      </Card>
    </Container>
  );
};

export default BioKhaat;
