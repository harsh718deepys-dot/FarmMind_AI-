import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Container, Card, Row, Col, Button, Badge } from 'react-bootstrap';
import { ShieldCheck, Leaf, AlertCircle, ScanLine } from 'lucide-react';
import { useFarmMind } from '../context/FarmMindContext';
import { DISEASE_LIBRARY } from '../data/farmData';
import { SectionHeader, EmptyState } from '../components/ui/FarmUI';

const Prescription = () => {
  const navigate = useNavigate();
  const { activeCrop, scans } = useFarmMind();
  const latestScan = scans?.[0] || null;
  const matchedGuide = latestScan
    ? DISEASE_LIBRARY.find((d) => d.name.toLowerCase() === latestScan.disease?.toLowerCase()) || DISEASE_LIBRARY[0]
    : null;

  return (
    <Container style={{ maxWidth: 900 }} className="py-4 px-3">
      <SectionHeader
        title="Crop Treatment Prescription"
        subtitle={`Based on recorded scans for ${activeCrop.name}`}
      />

      {!latestScan ? (
        <EmptyState
          icon={<ScanLine size={28} />}
          title="No disease scan recorded yet"
          description="Run an AI Disease Detection scan on your crop leaf to generate a treatment prescription."
          action={
            <Button className="btn-fm-primary" onClick={() => navigate(`/crops/${activeCrop.id}`)}>
              Open {activeCrop.name} Profile
            </Button>
          }
        />
      ) : (
        <Card className="fm-card border-0 overflow-hidden">
          <Card.Header className="text-white p-4 d-flex flex-wrap justify-content-between align-items-center gap-2" style={{ backgroundColor: 'var(--fm-primary)' }}>
            <div className="d-flex align-items-center gap-3">
              <ShieldCheck size={28} />
              <div>
                <h2 className="h5 fw-bold mb-0">{latestScan.crop} • {latestScan.disease}</h2>
                <small className="opacity-75">Severity: {latestScan.severity}% • Confidence: {latestScan.confidence}%</small>
              </div>
            </div>
            <Badge bg="light" text="dark">{latestScan.date}</Badge>
          </Card.Header>

          <Card.Body className="p-4 d-flex flex-column gap-4">
            <div>
              <h3 className="h6 fw-bold mb-2">Primary Chemical Treatment</h3>
              <div className="p-3 rounded-3 border" style={{ backgroundColor: 'var(--fm-bg)' }}>
                {matchedGuide?.chemical || latestScan.treatmentLogged || 'Consult local agronomist'}
              </div>
            </div>

            <div>
              <h3 className="h6 fw-bold mb-2 d-flex align-items-center gap-2" style={{ color: 'var(--fm-primary)' }}>
                <Leaf size={18} /> Biological / Organic Alternative
              </h3>
              <div className="p-3 rounded-3" style={{ backgroundColor: '#EAF2DB' }}>
                {matchedGuide?.organic || 'Jeevamrut / Neem oil preventive spray'}
              </div>
            </div>

            <div>
              <h3 className="h6 fw-bold mb-2 d-flex align-items-center gap-2">
                <AlertCircle size={18} className="text-warning" /> Safety Precautions
              </h3>
              <Row className="g-2 small">
                <Col sm={12}>
                  <div className="p-3 rounded-3 border">
                    {matchedGuide?.precautions || 'Wear protective gloves and avoid spraying in high wind or before rain.'}
                  </div>
                </Col>
              </Row>
            </div>
          </Card.Body>
        </Card>
      )}
    </Container>
  );
};

export default Prescription;
