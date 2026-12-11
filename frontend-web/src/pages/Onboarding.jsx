import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Container, Row, Col, Card, Form, Button } from 'react-bootstrap';
import { Sprout, MapPin, Ruler, Droplets } from 'lucide-react';
import { useFarmMind } from '../context/FarmMindContext';

const Onboarding = () => {
  const navigate = useNavigate();
  const { currentUser, addFarm, setLanguage, language } = useFarmMind();

  const [farmName, setFarmName] = useState('Main Farm');
  const [village, setVillage] = useState(currentUser?.village || '');
  const [area, setArea] = useState('');
  const [soilType, setSoilType] = useState('Black Cotton Soil');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!currentUser) {
      navigate('/register');
      return;
    }
    if (farmName.trim() && area.trim()) {
      addFarm({ name: farmName, area: `${area} Acres`, soilType, village });
    }
    navigate('/dashboard');
  };

  return (
    <div className="min-vh-100 d-flex align-items-center py-5" style={{ backgroundColor: 'var(--fm-bg)' }}>
      <Container style={{ maxWidth: 900 }}>
        <Card className="fm-card border-0 overflow-hidden">
          <Row className="g-0">
            <Col md={5} className="d-none d-md-flex flex-column justify-content-center p-5 text-white" style={{ backgroundColor: 'var(--fm-primary)' }}>
              <div className="d-flex align-items-center gap-2 mb-4">
                <Sprout size={26} />
                <span className="fm-display h5 fw-bold mb-0">FarmMind AI</span>
              </div>
              <h2 className="fm-display h3 fw-bold mb-3">Farm Onboarding</h2>
              <p className="small opacity-75 mb-0">
                Set up your farm soil and location details so crop profiles, irrigation schedules, and advisories match your field.
              </p>
            </Col>

            <Col md={7} className="p-4 p-md-5 bg-white">
              <h1 className="fm-display h4 fw-bold mb-1" style={{ color: 'var(--fm-primary)' }}>Welcome to FarmMind AI</h1>
              <p className="small mb-4" style={{ color: 'var(--fm-text-muted)' }}>
                {currentUser ? 'Add your farm details below.' : 'Create an account first or enter farm details to continue.'}
              </p>

              <Form onSubmit={handleSubmit}>
                <Form.Group className="mb-3">
                  <Form.Label className="small fw-semibold">Farm Name *</Form.Label>
                  <Form.Control required value={farmName} onChange={(e) => setFarmName(e.target.value)} placeholder="e.g., Shivar Plot 1" />
                </Form.Group>

                <Form.Group className="mb-3">
                  <Form.Label className="small fw-semibold"><MapPin size={14} className="me-1" />Village / District</Form.Label>
                  <Form.Control value={village} onChange={(e) => setVillage(e.target.value)} placeholder="Baramati, Pune" />
                </Form.Group>

                <Row className="g-3 mb-3">
                  <Col sm={6}>
                    <Form.Label className="small fw-semibold"><Ruler size={14} className="me-1" />Farm Area (Acres) *</Form.Label>
                    <Form.Control required type="number" step="0.1" value={area} onChange={(e) => setArea(e.target.value)} placeholder="e.g., 3.5" />
                  </Col>
                  <Col sm={6}>
                    <Form.Label className="small fw-semibold"><Droplets size={14} className="me-1" />Soil Type</Form.Label>
                    <Form.Select value={soilType} onChange={(e) => setSoilType(e.target.value)}>
                      <option>Black Cotton Soil</option>
                      <option>Red Loam Soil</option>
                      <option>Alluvial Soil</option>
                      <option>Clay / Paddy Soil</option>
                    </Form.Select>
                  </Col>
                </Row>

                <Form.Group className="mb-4">
                  <Form.Label className="small fw-semibold">Preferred Language</Form.Label>
                  <Form.Select value={language} onChange={(e) => setLanguage(e.target.value)}>
                    <option value="en">English</option>
                    <option value="hi">हिंदी (Hindi)</option>
                    <option value="mr">मराठी (Marathi)</option>
                  </Form.Select>
                </Form.Group>

                <Button type="submit" className="btn-fm-primary w-100">
                  {currentUser ? 'Save Farm & Open Dashboard' : 'Continue to Registration'}
                </Button>
              </Form>
            </Col>
          </Row>
        </Card>
      </Container>
    </div>
  );
};

export default Onboarding;
