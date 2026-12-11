import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Container, Row, Col, Card, Button, Form, Badge, Alert, Spinner, ListGroup
} from 'react-bootstrap';
import {
  Bot, Camera, Send, Mic, Volume2, MapPin, Navigation, Phone,
  Plus, Trash2, MessageSquare, TrendingDown, CheckCircle2, Sprout
} from 'lucide-react';
import { useFarmMind } from '../../context/FarmMindContext';
import { apiRequest } from '../../services/apiClient';
import { downscaleImageFile } from '../../utils/imageUtils';
import { SectionHeader } from '../../components/ui/FarmUI';

const STAGE_META = {
  awaiting_followup: { label: 'Follow-Up Q&A', cls: 'fm-badge-gold' },
  treatment_given: { label: 'Plan & Stores Ready', cls: 'fm-badge-lime' },
  monitoring: { label: 'Daily Photo Monitor', cls: 'fm-badge-fresh' },
};

function FormattedText({ text }) {
  const lines = String(text || '').split('\n');
  return (
    <div className="d-flex flex-column gap-1">
      {lines.map((line, i) => {
        if (!line.trim()) return <div key={i} style={{ height: 4 }} />;
        const parts = line.split(/(\*\*[^*]+\*\*)/g);
        return (
          <div key={i}>
            {parts.map((part, idx) =>
              part.startsWith('**') && part.endsWith('**') ? (
                <strong key={idx}>{part.slice(2, -2)}</strong>
              ) : (
                <span key={idx}>{part}</span>
              )
            )}
          </div>
        );
      })}
    </div>
  );
}

const CropDoctorChat = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeFarm, activeCrop, logoutUser, language, speak, startVoiceInput, t } = useFarmMind();

  const initialThreadParam = searchParams.get('thread') || '';
  const initialCropIdParam = searchParams.get('cropId') || '';

  const [threads, setThreads] = useState([]);
  const [activeThread, setActiveThread] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [listening, setListening] = useState(false);
  const [inputText, setInputText] = useState('');
  const [newScanCrop, setNewScanCrop] = useState(activeCrop?.name || 'Cotton');
  const [errorMsg, setErrorMsg] = useState('');
  const [needsAuth, setNeedsAuth] = useState(false);

  const followUpPhotoRef = useRef(null);
  const newThreadPhotoRef = useRef(null);
  const bottomScrollRef = useRef(null);

  const cropIdFilter = useMemo(() => initialCropIdParam || '', [initialCropIdParam]);
  const allFarmCrops = useMemo(() => activeFarm?.crops || [], [activeFarm]);

  const handleApiError = useCallback((err, fallback) => {
    if (err?.status === 401) {
      setNeedsAuth(true);
      setErrorMsg('Your app session needs a quick sign-in while online to access saved AI Doctor chats.');
    } else {
      setNeedsAuth(false);
      setErrorMsg(err?.message || fallback);
    }
  }, []);

  const loadThreadDetail = useCallback(async (threadId) => {
    if (!threadId) return;
    setLoadingMessages(true);
    setErrorMsg('');
    setNeedsAuth(false);
    try {
      const data = await apiRequest(`/api/v1/chatbot/threads/${threadId}`, { timeoutMs: 12000 });
      setActiveThread(data.thread || null);
      setMessages(data.messages || []);
    } catch (err) {
      handleApiError(err, 'Could not load saved chat thread.');
    } finally {
      setLoadingMessages(false);
    }
  }, [handleApiError]);

  const loadThreads = useCallback(async (preferredId = '') => {
    setLoadingThreads(true);
    setErrorMsg('');
    setNeedsAuth(false);
    try {
      const qs = cropIdFilter ? `?crop_id=${encodeURIComponent(cropIdFilter)}` : '';
      const data = await apiRequest(`/api/v1/chatbot/threads${qs}`, { timeoutMs: 12000 });
      const list = data.threads || [];
      setThreads(list);
      const targetId = preferredId || initialThreadParam || list[0]?.id || '';
      if (targetId && list.some((item) => item.id === targetId)) {
        await loadThreadDetail(targetId);
      } else if (list[0]) {
        await loadThreadDetail(list[0].id);
      } else {
        setActiveThread(null);
        setMessages([]);
      }
    } catch (err) {
      handleApiError(err, 'Connect to backend to access saved AI Crop Doctor chats.');
    } finally {
      setLoadingThreads(false);
    }
  }, [cropIdFilter, initialThreadParam, loadThreadDetail, handleApiError]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadThreads(initialThreadParam);
    }, 0);
    return () => clearTimeout(timer);
  }, [loadThreads, initialThreadParam]);

  useEffect(() => {
    bottomScrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending, uploadingPhoto]);

  const handleSelectThread = (threadId) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('thread', threadId);
      return next;
    });
    loadThreadDetail(threadId);
  };

  const handleSendText = async (overrideText = null, { fromVoice = false } = {}) => {
    const clean = String(overrideText ?? inputText).trim();
    if (!clean || !activeThread || sending) return;
    if (overrideText == null) setInputText('');
    setSending(true);
    setErrorMsg('');
    try {
      const res = await apiRequest(`/api/v1/chatbot/threads/${activeThread.id}/message`, {
        method: 'POST',
        body: JSON.stringify({ text: clean, lang: language || 'en' }),
        timeoutMs: 20000,
      });
      if (res.thread) {
        setActiveThread(res.thread);
        setThreads((prev) => prev.map((item) => (item.id === res.thread.id ? res.thread : item)));
      }
      if (Array.isArray(res.newMessages)) {
        setMessages((prev) => [...prev, ...res.newMessages]);
        if (fromVoice) {
          const aiMsg = [...res.newMessages].reverse().find((m) => m.sender === 'ai');
          if (aiMsg?.text) speak(aiMsg.text);
        }
      }
    } catch (err) {
      handleApiError(err, 'Failed to send reply.');
    } finally {
      setSending(false);
    }
  };

  const handleUploadFollowUpPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeThread || uploadingPhoto) return;

    setUploadingPhoto(true);
    setErrorMsg('');
    try {
      const prepared = await downscaleImageFile(file, 640, 0.88).catch(() => null);
      const formData = new FormData();
      formData.append('file', prepared?.blob || file, file.name || 'daily-leaf.jpg');
      formData.append('crop', activeThread.cropName || 'Cotton');
      formData.append('note', inputText.trim());
      formData.append('lang', language || 'en');
      if (inputText.trim()) setInputText('');

      const res = await apiRequest(`/api/v1/chatbot/threads/${activeThread.id}/image`, {
        method: 'POST',
        body: formData,
        timeoutMs: 25000,
      });
      if (res.thread) {
        setActiveThread(res.thread);
        setThreads((prev) => prev.map((item) => (item.id === res.thread.id ? res.thread : item)));
      }
      if (Array.isArray(res.newMessages)) {
        setMessages((prev) => [...prev, ...res.newMessages]);
      }
    } catch (err) {
      handleApiError(err, 'Could not analyze follow-up crop image.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleStartNewThreadFromPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || uploadingPhoto) return;

    setUploadingPhoto(true);
    setErrorMsg('');
    try {
      const prepared = await downscaleImageFile(file, 640, 0.88).catch(() => null);
      const matchedCrop = allFarmCrops.find((c) => c.name === newScanCrop);
      const formData = new FormData();
      formData.append('file', prepared?.blob || file, file.name || 'leaf-scan.jpg');
      formData.append('crop', newScanCrop);
      if (matchedCrop?.id || initialCropIdParam) {
        formData.append('cropId', matchedCrop?.id || initialCropIdParam);
      }
      formData.append('lang', language || 'en');

      const res = await apiRequest('/api/v1/chatbot/threads/from-image', {
        method: 'POST',
        body: formData,
        timeoutMs: 25000,
      });
      if (res.thread) {
        setThreads((prev) => [res.thread, ...prev]);
        setActiveThread(res.thread);
        setMessages(res.messages || []);
        setSearchParams({ thread: res.thread.id });
      }
    } catch (err) {
      handleApiError(err, 'Could not start scan consultation.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleDeleteThread = async (threadId, e) => {
    e.stopPropagation();
    try {
      await apiRequest(`/api/v1/chatbot/threads/${threadId}`, { method: 'DELETE' });
      const remaining = threads.filter((tItem) => tItem.id !== threadId);
      setThreads(remaining);
      if (activeThread?.id === threadId) {
        if (remaining[0]) {
          handleSelectThread(remaining[0].id);
        } else {
          setActiveThread(null);
          setMessages([]);
        }
      }
    } catch (err) {
      setErrorMsg(err.message || 'Could not delete thread.');
    }
  };

  const handleVoice = () => {
    setErrorMsg('');
    setListening(true);
    startVoiceInput(
      (transcript) => {
        setListening(false);
        handleSendText(transcript, { fromVoice: true });
      },
      (errMsg) => {
        setListening(false);
        if (errMsg && errMsg !== 'cancelled') {
          setErrorMsg(errMsg);
        }
      }
    );
  };

  const lastAiMsg = [...messages].reverse().find((m) => m.sender === 'ai');
  const quickReplies = lastAiMsg?.metadata?.quickReplies || [];

  return (
    <Container fluid="xl" className="py-3 py-md-4 px-3 px-md-4 fm-animate-in">
      <SectionHeader
        title="AI Crop Doctor & Daily Monitor"
        subtitle="Scan leaf → Diagnose cause & follow-up → Get treatment, fertilizers & nearby stores → Track recovery with daily crop photos"
        action={
          <div className="d-flex flex-wrap gap-2">
            <Button size="sm" className="btn-fm-secondary d-inline-flex align-items-center gap-1" onClick={() => navigate('/disease-detection')}>
              <Camera size={14} /> Open Full Leaf Scanner
            </Button>
          </div>
        }
      />

      {errorMsg && (
        <Alert
          variant="warning"
          dismissible
          onClose={() => { setErrorMsg(''); setNeedsAuth(false); }}
          className="rounded-4 small d-flex flex-wrap align-items-center justify-content-between gap-2"
        >
          <span>{errorMsg}</span>
          {needsAuth && (
            <div className="d-flex gap-2">
              <Button
                size="sm"
                className="btn-fm-primary py-1 px-3"
                style={{ minHeight: 32 }}
                onClick={() => {
                  logoutUser();
                  navigate('/login');
                }}
              >
                Sign In Now →
              </Button>
              <Button
                size="sm"
                variant="outline-success"
                className="py-1 px-2"
                style={{ minHeight: 32 }}
                onClick={() => {
                  logoutUser();
                  navigate('/register');
                }}
              >
                Register
              </Button>
            </div>
          )}
        </Alert>
      )}

      <input
        ref={newThreadPhotoRef}
        type="file"
        accept="image/*"
        onChange={handleStartNewThreadFromPhoto}
        className="d-none"
      />
      <input
        ref={followUpPhotoRef}
        type="file"
        accept="image/*"
        onChange={handleUploadFollowUpPhoto}
        className="d-none"
      />

      <Row className="g-3 g-lg-4">
        {/* Saved Chats Sidebar */}
        <Col lg={4}>
          <Card className="fm-card border-0 h-100">
            <Card.Body className="p-3 d-flex flex-column gap-3">
              <div className="p-3 rounded-4" style={{ backgroundColor: 'var(--fm-pale)' }}>
                <div className="small fw-bold mb-2 d-flex align-items-center gap-1" style={{ color: 'var(--fm-primary)' }}>
                  <Plus size={15} /> Start New Leaf Scan / Daily Check
                </div>
                <div className="d-flex gap-2">
                  <Form.Select size="sm" value={newScanCrop} onChange={(e) => setNewScanCrop(e.target.value)}>
                    {['Cotton', 'Maize', 'Rice'].map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </Form.Select>
                  <Button
                    size="sm"
                    className="btn-fm-primary text-nowrap d-inline-flex align-items-center gap-1"
                    disabled={uploadingPhoto}
                    onClick={() => newThreadPhotoRef.current?.click()}
                  >
                    <Camera size={14} /> Scan &amp; Chat
                  </Button>
                </div>
              </div>

              <div className="d-flex justify-content-between align-items-center">
                <span className="small fw-bold" style={{ color: 'var(--fm-text-muted)' }}>
                  Saved Consultations ({threads.length})
                </span>
                {loadingThreads && <Spinner size="sm" animation="border" variant="success" />}
              </div>

              {threads.length === 0 && !loadingThreads ? (
                <div className="p-4 text-center rounded-4 small" style={{ backgroundColor: 'var(--fm-bg)', color: 'var(--fm-text-muted)' }}>
                  <MessageSquare size={26} className="mb-2 opacity-50" />
                  <div className="fw-semibold mb-1">No saved diagnostic chats yet</div>
                  <div>Scan a leaf above or from the Disease Scanner to start a persistent AI Doctor chat thread.</div>
                </div>
              ) : (
                <ListGroup variant="flush" className="d-flex flex-column gap-2" style={{ maxHeight: 430, overflowY: 'auto' }}>
                  {threads.map((th) => {
                    const active = activeThread?.id === th.id;
                    const st = STAGE_META[th.stage] || STAGE_META.monitoring;
                    return (
                      <ListGroup.Item
                        key={th.id}
                        action
                        onClick={() => handleSelectThread(th.id)}
                        className="rounded-4 border p-3"
                        style={{
                          backgroundColor: active ? 'var(--fm-pale)' : '#FFFFFF',
                          borderColor: active ? 'var(--fm-lime)' : 'var(--fm-border)',
                        }}
                      >
                        <div className="d-flex justify-content-between align-items-start gap-2">
                          <div className="fw-bold small text-truncate">{th.title}</div>
                          <Button
                            size="sm"
                            variant="link"
                            className="p-0 text-danger"
                            aria-label={`Delete ${th.title}`}
                            onClick={(e) => handleDeleteThread(th.id, e)}
                          >
                            <Trash2 size={13} />
                          </Button>
                        </div>
                        <div className="d-flex flex-wrap align-items-center gap-1 mt-1">
                          <Badge pill className={st.cls} style={{ fontSize: 10 }}>{st.label}</Badge>
                          <Badge bg="light" text="dark" className="border" style={{ fontSize: 10 }}>
                            📷 {th.scanCount || 1}
                          </Badge>
                          <Badge bg="light" text="dark" className="border" style={{ fontSize: 10 }}>
                            Severity {th.latestSeverity}%
                          </Badge>
                        </div>
                        <div className="mt-1" style={{ fontSize: 11, color: 'var(--fm-text-muted)' }}>
                          Updated: {String(th.updatedAt || '').slice(0, 10)}
                        </div>
                      </ListGroup.Item>
                    );
                  })}
                </ListGroup>
              )}
            </Card.Body>
          </Card>
        </Col>

        {/* Active Persistent Chat Thread */}
        <Col lg={8}>
          {activeThread ? (
            <Card className="fm-card border-0 overflow-hidden">
              <Card.Header className="text-white p-3 p-md-4" style={{ backgroundColor: 'var(--fm-primary)' }}>
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                  <div className="d-flex align-items-center gap-2">
                    <Bot size={20} />
                    <div>
                      <div className="fw-bold">{activeThread.title}</div>
                      <div className="small opacity-75 d-flex flex-wrap align-items-center gap-2">
                        <span><Sprout size={12} className="me-1" />{activeThread.cropName}</span>
                        {activeThread.locationLabel && (
                          <span><MapPin size={12} className="me-1" />{activeThread.locationLabel}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <Badge pill className="fm-badge-lime px-3 py-2 d-inline-flex align-items-center gap-1">
                      {activeThread.scanCount > 1 ? <TrendingDown size={13} /> : <CheckCircle2 size={13} />}
                      Baseline {activeThread.baselineSeverity}% → Now {activeThread.latestSeverity}%
                    </Badge>
                  </div>
                </div>
              </Card.Header>

              <Card.Body className="p-3 p-md-4 d-flex flex-column gap-3" style={{ backgroundColor: 'var(--fm-bg)', height: 470, overflowY: 'auto' }}>
                {loadingMessages ? (
                  <div className="text-center py-5">
                    <Spinner animation="border" variant="success" />
                  </div>
                ) : (
                  messages.map((m) => {
                    const stores = m.metadata?.stores || [];
                    const isUser = m.sender === 'user';
                    return (
                      <div
                        key={m.id}
                        className={`p-3 rounded-4 small ${isUser ? 'text-white align-self-end' : 'bg-white border align-self-start'}`}
                        style={{
                          maxWidth: '90%',
                          backgroundColor: isUser ? 'var(--fm-primary)' : undefined,
                        }}
                      >
                        {m.imageDataUrl && (
                          <img
                            src={m.imageDataUrl}
                            alt="Uploaded crop leaf"
                            className="w-100 rounded-3 object-fit-cover mb-2"
                            style={{ maxHeight: 190 }}
                          />
                        )}
                        <FormattedText text={m.text} />

                        {/* Nearby Pesticide & Fertilizer Stores Card inside Chat */}
                        {stores.length > 0 && (
                          <div className="mt-3 pt-2 border-top d-flex flex-column gap-2">
                            <div className="fw-bold d-flex align-items-center gap-1" style={{ color: 'var(--fm-primary)' }}>
                              <MapPin size={14} /> Nearby Pesticide &amp; Fertilizer Stores
                            </div>
                            {stores.map((s) => (
                              <div key={s.id || s.name} className="p-2 rounded-3 border bg-light d-flex flex-wrap justify-content-between align-items-center gap-2">
                                <div>
                                  <div className="fw-bold">{s.name}</div>
                                  <div style={{ fontSize: 11, color: 'var(--fm-text-muted)' }}>
                                    {s.address} • {s.rating}
                                  </div>
                                </div>
                                <div className="d-flex gap-1">
                                  {s.phone && (
                                    <Button
                                      as="a"
                                      href={`tel:${s.phone}`}
                                      size="sm"
                                      variant="outline-secondary"
                                      className="rounded-pill py-0 px-2 d-inline-flex align-items-center gap-1"
                                      style={{ fontSize: 11, minHeight: 28 }}
                                    >
                                      <Phone size={11} /> Call
                                    </Button>
                                  )}
                                  {s.directionsUrl && (
                                    <Button
                                      as="a"
                                      href={s.directionsUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      size="sm"
                                      className="btn-fm-lime rounded-pill py-0 px-2 d-inline-flex align-items-center gap-1"
                                      style={{ fontSize: 11, minHeight: 28 }}
                                    >
                                      <Navigation size={11} /> Directions
                                    </Button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="mt-2 pt-1 border-top d-flex justify-content-between align-items-center gap-2" style={{ fontSize: 11, opacity: 0.85 }}>
                          <span>{m.tag || m.messageType} • {String(m.createdAt || '').slice(0, 10)}</span>
                          {!isUser && (
                            <Button
                              variant="link"
                              size="sm"
                              className="p-0 text-decoration-none fw-semibold"
                              style={{ fontSize: 11, color: 'var(--fm-primary)' }}
                              onClick={() => speak(m.text)}
                            >
                              <Volume2 size={12} className="me-1" /> {t('readAloud')}
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}

                {(sending || uploadingPhoto) && (
                  <div className="align-self-start bg-white border rounded-4 px-3 py-2 small d-inline-flex align-items-center gap-2">
                    <Spinner size="sm" animation="grow" variant="success" />
                    {uploadingPhoto ? 'Scanning follow-up leaf photo & comparing severity...' : 'AI Doctor analyzing...'}
                  </div>
                )}
                <div ref={bottomScrollRef} />
              </Card.Body>

              {/* Quick Follow-Up Reply Chips */}
              {quickReplies.length > 0 && (
                <div className="bg-white border-top px-3 py-2 d-flex gap-2 overflow-auto">
                  {quickReplies.map((qr) => (
                    <Button
                      key={qr}
                      size="sm"
                      variant="outline-success"
                      className="rounded-pill text-nowrap"
                      disabled={sending || uploadingPhoto}
                      onClick={() => {
                        if (qr.toLowerCase().includes('camera button')) {
                          followUpPhotoRef.current?.click();
                        } else {
                          handleSendText(qr);
                        }
                      }}
                    >
                      {qr}
                    </Button>
                  ))}
                </div>
              )}

              {/* Persistent Chat + Daily Photo Upload Composer */}
              {errorMsg && !needsAuth && (
                <Alert
                  variant="danger"
                  dismissible
                  onClose={() => setErrorMsg('')}
                  className="mx-3 mt-2 mb-0 py-2 rounded-3 small"
                >
                  <strong>Upload Rejected:</strong> {errorMsg}
                </Alert>
              )}
              <Card.Footer className="bg-white border-top p-3">
                <div className="d-flex flex-wrap gap-2 align-items-center">
                  <Button
                    size="sm"
                    className="btn-fm-lime d-inline-flex align-items-center gap-1 px-3"
                    disabled={uploadingPhoto || sending}
                    onClick={() => followUpPhotoRef.current?.click()}
                    title="Send post-fertilizer or daily monitoring crop photo in this chat"
                  >
                    <Camera size={16} />
                    <span className="d-none d-sm-inline">Daily Crop Photo</span>
                  </Button>
                  <Button
                    size="sm"
                    variant={listening ? 'danger' : 'outline-secondary'}
                    onClick={handleVoice}
                    aria-label="Voice input"
                  >
                    <Mic size={16} />
                  </Button>
                  <Form.Control
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSendText()}
                    placeholder={
                      activeThread.stage === 'awaiting_followup'
                        ? 'Answer the follow-up questions to get treatment & stores...'
                        : 'Ask further or add note with today’s crop photo...'
                    }
                    className="flex-grow-1"
                  />
                  <Button
                    className="btn-fm-primary"
                    disabled={sending || uploadingPhoto || !inputText.trim()}
                    onClick={() => handleSendText()}
                    aria-label="Send message"
                  >
                    <Send size={16} />
                  </Button>
                </div>
              </Card.Footer>
            </Card>
          ) : (
            <Card className="fm-card border-0 p-5 text-center">
              <Bot size={42} className="mx-auto mb-3" style={{ color: 'var(--fm-primary)' }} />
              <h3 className="h5 fw-bold mb-2">Your Saved AI Crop Doctor &amp; Growth Log</h3>
              <p className="small mb-4" style={{ color: 'var(--fm-text-muted)', maxWidth: 460, margin: '0 auto' }}>
                Scan a leaf to receive the disease name &amp; cause, answer follow-up questions for exact pesticide/fertilizer plans + nearby stores, and keep uploading daily crop photos inside the same saved chat.
              </p>
              <div className="d-flex flex-wrap justify-content-center gap-2">
                <Button className="btn-fm-lime" onClick={() => newThreadPhotoRef.current?.click()}>
                  <Camera size={16} className="me-1" /> Scan Leaf &amp; Start Chat
                </Button>
                <Button variant="outline-success" onClick={() => navigate('/disease-detection')}>
                  Open Disease Scanner
                </Button>
              </div>
            </Card>
          )}
        </Col>
      </Row>
    </Container>
  );
};

export default CropDoctorChat;
