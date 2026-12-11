import React, { useState } from 'react';
import { Container, Row, Col, Card, Form, Badge } from 'react-bootstrap';
import { Sprout } from 'lucide-react';
import { SectionHeader } from '../components/ui/FarmUI';

const VARIETIES_DATA = [
  { crop: 'Cotton', name: 'BG-II Hybrid (Rashi 659)', region: 'Maharashtra, MP', duration: '155–165 Days', water: 'Medium', yield: '10–12 q/acre', resistance: 'Bollworm tolerant' },
  { crop: 'Maize', name: 'Bio-9544 / DHM-117', region: 'Maharashtra, Karnataka', duration: '100–110 Days', water: 'Medium', yield: '24–28 q/acre', resistance: 'Turcicum Leaf Blight tolerant' },
  { crop: 'Rice', name: 'Indrayani', region: 'Western Maharashtra', duration: '135–140 Days', water: 'High', yield: '15–17 q/acre', resistance: 'Medium Blast tolerance' },
  { crop: 'Rice', name: 'Pusa Basmati 1509', region: 'North-Western Plains', duration: '115–120 Days', water: 'Medium', yield: '20–22 q/acre', resistance: 'Lodging tolerant' },
];

const Varieties = () => {
  const [cropFilter, setCropFilter] = useState('All');
  const items = VARIETIES_DATA.filter((v) => cropFilter === 'All' || v.crop === cropFilter);

  return (
    <Container fluid="xl" className="py-4 px-3 px-md-4">
      <SectionHeader
        title="Crop Variety Reference"
        subtitle="Select a crop to compare duration, water need, and disease tolerance"
        action={
          <Form.Select value={cropFilter} onChange={(e) => setCropFilter(e.target.value)} style={{ width: 170 }}>
            <option value="All">All Crops</option>
            <option value="Cotton">Cotton</option>
            <option value="Maize">Maize</option>
            <option value="Rice">Rice</option>
          </Form.Select>
        }
      />

      <Row className="g-4">
        {items.map((v) => (
          <Col md={6} key={v.name}>
            <Card className="fm-card h-100 border-0">
              <Card.Body className="p-4 d-flex flex-column gap-2">
                <div className="d-flex justify-content-between align-items-center">
                  <Badge pill className="fm-badge-fresh"><Sprout size={12} className="me-1" />{v.crop}</Badge>
                  <span className="small fw-semibold text-muted">{v.duration}</span>
                </div>
                <h2 className="h5 fw-bold mb-0">{v.name}</h2>
                <div className="small text-muted mb-2">{v.region}</div>
                <div className="row g-2 small">
                  <div className="col-6"><div className="p-2 rounded-3 border">Water: <strong>{v.water}</strong></div></div>
                  <div className="col-6"><div className="p-2 rounded-3 border">Ref Yield: <strong>{v.yield}</strong></div></div>
                </div>
                <div className="small mt-1"><strong>Tolerance:</strong> {v.resistance}</div>
              </Card.Body>
            </Card>
          </Col>
        ))}
      </Row>
    </Container>
  );
};

export default Varieties;
