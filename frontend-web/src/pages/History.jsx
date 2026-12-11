import React from 'react';
import { Container, Row, Col, Card, Badge } from 'react-bootstrap';
import { Pill, ShieldCheck, Calendar } from 'lucide-react';
import { useFarmMind } from '../context/FarmMindContext';
import { SectionHeader } from '../components/ui/FarmUI';

const History = () => {
  const { treatments, scans } = useFarmMind();

  return (
    <Container fluid="xl" className="py-4 px-3 px-md-4">
      <SectionHeader
        title="Treatment & Scan History"
        subtitle="Offline record of applied treatments and leaf scan progression"
      />

      <Row className="g-4">
        <Col lg={6}>
          <Card className="fm-card border-0 h-100">
            <Card.Body className="p-4">
              <h2 className="h6 fw-bold mb-3 d-flex align-items-center gap-2">
                <Pill size={18} style={{ color: 'var(--fm-primary)' }} /> Applied Treatments ({treatments.length})
              </h2>
              <div className="d-flex flex-column gap-2">
                {treatments.map((tr) => (
                  <div key={tr.id} className="p-3 rounded-3 border">
                    <div className="d-flex justify-content-between align-items-center small mb-1">
                      <strong>{tr.crop} • {tr.target}</strong>
                      <Badge pill className="fm-badge-fresh">{tr.kind}</Badge>
                    </div>
                    <div className="small fw-semibold">{tr.product}</div>
                    <div style={{ fontSize: 11, color: 'var(--fm-text-muted)' }}><Calendar size={11} className="me-1" />{tr.date} • {tr.status}</div>
                  </div>
                ))}
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col lg={6}>
          <Card className="fm-card border-0 h-100">
            <Card.Body className="p-4">
              <h2 className="h6 fw-bold mb-3 d-flex align-items-center gap-2">
                <ShieldCheck size={18} style={{ color: 'var(--fm-primary)' }} /> Leaf Scan History ({scans.length})
              </h2>
              <div className="d-flex flex-column gap-2">
                {scans.map((s) => (
                  <div key={s.id} className="p-3 rounded-3 border">
                    <div className="d-flex justify-content-between align-items-center small mb-1">
                      <strong>{s.crop} — {s.disease}</strong>
                      <Badge pill className="fm-badge-fresh">Score: {s.healthScore}/100</Badge>
                    </div>
                    <div className="small text-muted">Confidence: {s.confidence}% • Severity: {s.severity}% • {s.date}</div>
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

export default History;
