import React, { useState } from 'react';
import { Container, Card, Form, Button, Row, Col, Badge, Alert } from 'react-bootstrap';
import { CheckCircle2, Plus, Bell } from 'lucide-react';
import { useFarmMind } from '../context/FarmMindContext';
import { requestPushNotifications, showLocalReminderNotification } from '../services/notificationService';
import { SectionHeader } from '../components/ui/FarmUI';

const Tasks = () => {
  const { reminders, toggleReminder, addReminder } = useFarmMind();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Irrigation');
  const [notifStatus, setNotifStatus] = useState('');

  const handleAdd = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    addReminder(title.trim(), category, 'Tomorrow, 7:00 AM');
    showLocalReminderNotification('FarmMind Reminder Added', title.trim());
    setTitle('');
  };

  const handleEnablePush = async () => {
    try {
      const res = await requestPushNotifications();
      setNotifStatus(res.message + (res.token ? ` (FCM Token ready)` : ''));
    } catch (err) {
      setNotifStatus(err.message);
    }
  };

  return (
    <Container style={{ maxWidth: 880 }} className="py-4 px-3">
      <SectionHeader
        title="Farming Reminders & Push Alerts"
        subtitle="Irrigation, leaf monitoring, and spray schedules with FCM / browser notifications"
        action={
          <Button size="sm" className="btn-fm-secondary d-inline-flex align-items-center gap-1" onClick={handleEnablePush}>
            <Bell size={15} /> Enable Push Alerts
          </Button>
        }
      />

      {notifStatus && (
        <Alert variant="info" dismissible onClose={() => setNotifStatus('')} className="small">
          {notifStatus}
        </Alert>
      )}

      <Card className="fm-card border-0 mb-4">
        <Card.Body className="p-3">
          <Form onSubmit={handleAdd}>
            <Row className="g-2">
              <Col sm={6}>
                <Form.Control value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add reminder (e.g. Check Cotton leaves)..." />
              </Col>
              <Col sm={3}>
                <Form.Select value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="Irrigation">Irrigation</option>
                  <option value="Monitoring">Monitoring</option>
                  <option value="Spray">Spray</option>
                  <option value="Fertilizer">Fertilizer</option>
                </Form.Select>
              </Col>
              <Col sm={3}>
                <Button type="submit" className="btn-fm-primary w-100 d-inline-flex align-items-center justify-content-center gap-1">
                  <Plus size={16} /> Add
                </Button>
              </Col>
            </Row>
          </Form>
        </Card.Body>
      </Card>

      <div className="d-flex flex-column gap-2">
        {reminders.map((r) => (
          <Card
            key={r.id}
            onClick={() => toggleReminder(r.id)}
            className="fm-card border-0"
            style={{ cursor: 'pointer', opacity: r.done ? 0.65 : 1 }}
          >
            <Card.Body className="p-3 d-flex justify-content-between align-items-center">
              <div className="d-flex align-items-center gap-3">
                <CheckCircle2 size={20} style={{ color: r.done ? 'var(--fm-secondary)' : '#ADB5BD' }} />
                <div>
                  <div className={`small fw-bold ${r.done ? 'text-decoration-line-through' : ''}`}>{r.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--fm-text-muted)' }}>{r.category} • {r.due}</div>
                </div>
              </div>
              <Badge pill className={r.done ? 'fm-badge-fresh' : 'fm-badge-gold'}>{r.done ? 'Done' : 'Pending'}</Badge>
            </Card.Body>
          </Card>
        ))}
      </div>
    </Container>
  );
};

export default Tasks;
