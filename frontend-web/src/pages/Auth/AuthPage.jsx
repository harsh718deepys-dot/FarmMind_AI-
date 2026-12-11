import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Container, Card, Form, Button, Alert, InputGroup, Row, Col, Spinner } from 'react-bootstrap';
import { Eye, EyeOff, ArrowRight, UserPlus, LogIn } from 'lucide-react';
import { useFarmMind } from '../../context/FarmMindContext';
import { LocationSelector } from '../../components/ui/FarmUI';

const AuthPage = ({ mode = 'login' }) => {
  const navigate = useNavigate();
  const { registerUser, loginUser, language, t } = useFarmMind();

  const [form, setForm] = useState({
    fullName: '',
    username: '',
    age: '',
    mobile: '',
    stateName: '',
    district: '',
    taluka: '',
    village: '',
    latitude: null,
    longitude: null,
    password: '',
    confirmPassword: '',
    preferredLanguage: language || 'en',
  });
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isRegister = mode === 'register';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (isRegister) {
      if (!form.fullName.trim() || !form.username.trim() || !form.password || !form.stateName || !form.district || !form.taluka || !form.village) {
        setError(t('errRequired'));
        return;
      }
      if (!/^\d{10}$/.test(form.mobile.trim())) {
        setError(t('errMobile'));
        return;
      }
      if (form.password.length < 3) {
        setError(t('errPwdLen'));
        return;
      }
      if (form.password !== form.confirmPassword) {
        setError(t('errPwdMatch'));
        return;
      }
      setLoading(true);
      try {
        const res = await registerUser(form);
        if (!res?.ok) {
          setError(res?.error || 'Registration failed. Please try again.');
          return;
        }
        navigate('/login');
      } catch (err) {
        setError(err?.message || 'Registration failed. Please try again.');
      } finally {
        setLoading(false);
      }
    } else {
      if (!form.username.trim() || !form.password) {
        setError('Please enter your username and password.');
        return;
      }
      setLoading(true);
      try {
        const res = await loginUser(form.username, form.password);
        if (!res?.ok) {
          setError(res?.error || 'Login failed. Please try again.');
          return;
        }
        navigate('/dashboard');
      } catch (err) {
        setError(err?.message || 'Login failed. Please try again.');
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div className="min-vh-100 d-flex align-items-center py-5" style={{ backgroundColor: 'var(--fm-bg)' }}>
      <Container style={{ maxWidth: 540 }}>
        <Card className="fm-card border-0 p-3 p-md-4">
          <Card.Body>
            <div className="d-flex align-items-center gap-3 mb-4">
              <div
                className="rounded-3 d-flex align-items-center justify-content-center border flex-shrink-0"
                style={{ width: 48, height: 48, backgroundColor: '#F8F7F1', borderColor: 'var(--fm-border)' }}
              >
                <img src="./logo.png" alt="FarmMind AI" style={{ width: 38, height: 38, objectFit: 'contain' }} />
              </div>
              <div>
                <h1 className="fm-display h4 fw-bold mb-0" style={{ color: 'var(--fm-primary)' }}>
                  {isRegister ? t('createAccountTitle') : t('loginTitle')}
                </h1>
                <p className="small mb-0" style={{ color: 'var(--fm-text-muted)' }}>
                  {isRegister
                    ? 'Offline-first local account • Syncs when backend is connected'
                    : 'Demo login: username "ramesh", password "123"'}
                </p>
              </div>
            </div>

            {error && (
              <Alert variant="danger" className="py-2 small fw-semibold">
                {error}
              </Alert>
            )}

            <Form onSubmit={handleSubmit} noValidate>
              {isRegister && (
                <>
                  <Form.Group className="mb-3" controlId="authFullName">
                    <Form.Label className="small fw-semibold">{t('fullNameLabel')} *</Form.Label>
                    <Form.Control
                      type="text"
                      required
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      placeholder="Enter full name"
                    />
                  </Form.Group>

                  <Row className="g-3 mb-3">
                    <Col sm={4}>
                      <Form.Group controlId="authAge">
                        <Form.Label className="small fw-semibold">{t('ageLabel')}</Form.Label>
                        <Form.Control
                          type="number"
                          min={18}
                          max={99}
                          value={form.age}
                          onChange={(e) => setForm({ ...form, age: e.target.value })}
                          placeholder="Age"
                        />
                      </Form.Group>
                    </Col>
                    <Col sm={8}>
                      <Form.Group controlId="authMobile">
                        <Form.Label className="small fw-semibold">{t('mobileLabel')} *</Form.Label>
                        <Form.Control
                          type="tel"
                          required
                          value={form.mobile}
                          onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                          placeholder="Enter 10-digit mobile number"
                        />
                      </Form.Group>
                    </Col>
                  </Row>

                  <div className="mb-3">
                    <LocationSelector
                      value={{
                        state: form.stateName,
                        district: form.district,
                        taluka: form.taluka,
                        village: form.village,
                        latitude: form.latitude,
                        longitude: form.longitude,
                      }}
                      onChange={(loc) =>
                        setForm((prev) => ({
                          ...prev,
                          stateName: loc.state,
                          district: loc.district,
                          taluka: loc.taluka,
                          village: loc.village,
                          latitude: loc.latitude,
                          longitude: loc.longitude,
                        }))
                      }
                    />
                  </div>

                  <Form.Group className="mb-3" controlId="authLang">
                    <Form.Label className="small fw-semibold">{t('preferredLangLabel')}</Form.Label>
                    <Form.Select
                      value={form.preferredLanguage}
                      onChange={(e) => setForm({ ...form, preferredLanguage: e.target.value })}
                    >
                      <option value="en">English</option>
                      <option value="hi">हिंदी</option>
                      <option value="mr">मराठी</option>
                    </Form.Select>
                  </Form.Group>
                </>
              )}

              <Form.Group className="mb-3" controlId="authUsername">
                <Form.Label className="small fw-semibold">{t('usernameLabel')} *</Form.Label>
                <Form.Control
                  type="text"
                  required
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  placeholder="Enter username or email (syncs Mobile & Web)"
                />
              </Form.Group>

              <Form.Group className="mb-3" controlId="authPassword">
                <Form.Label className="small fw-semibold">{t('passwordLabel')} *</Form.Label>
                <InputGroup>
                  <Form.Control
                    type={showPwd ? 'text' : 'password'}
                    required
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Enter password"
                  />
                  <Button
                    variant="outline-secondary"
                    type="button"
                    aria-label="Toggle password visibility"
                    onClick={() => setShowPwd((v) => !v)}
                  >
                    {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                  </Button>
                </InputGroup>
              </Form.Group>

              {isRegister && (
                <Form.Group className="mb-4" controlId="authConfirmPassword">
                  <Form.Label className="small fw-semibold">{t('confirmPasswordLabel')} *</Form.Label>
                  <InputGroup>
                    <Form.Control
                      type={showConfirm ? 'text' : 'password'}
                      required
                      value={form.confirmPassword}
                      onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                      placeholder="Re-enter password"
                    />
                    <Button
                      variant="outline-secondary"
                      type="button"
                      aria-label="Toggle confirm password visibility"
                      onClick={() => setShowConfirm((v) => !v)}
                    >
                      {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                    </Button>
                  </InputGroup>
                </Form.Group>
              )}

              <Button type="submit" disabled={loading} className="btn-fm-primary w-100 d-flex align-items-center justify-content-center gap-2">
                {loading ? (
                  <Spinner size="sm" animation="border" />
                ) : isRegister ? (
                  <UserPlus size={18} />
                ) : (
                  <LogIn size={18} />
                )}
                <span>{isRegister ? t('registerBtn') : t('loginBtn')}</span>
                <ArrowRight size={16} />
              </Button>
            </Form>

            <div className="text-center small mt-4 pt-3 border-top" style={{ color: 'var(--fm-text-muted)' }}>
              {isRegister ? (
                <>
                  Already have an account?{' '}
                  <Link to="/login" className="fw-bold text-decoration-none" style={{ color: 'var(--fm-primary)' }}>
                    Login here
                  </Link>
                </>
              ) : (
                <>
                  New to FarmMind AI?{' '}
                  <Link to="/register" className="fw-bold text-decoration-none" style={{ color: 'var(--fm-primary)' }}>
                    Create an account
                  </Link>
                </>
              )}
            </div>
          </Card.Body>
        </Card>
      </Container>
    </div>
  );
};

export default AuthPage;
