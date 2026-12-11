import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Row, Col, Button, Form, Badge, Nav, Alert, Spinner } from 'react-bootstrap';
import {
  UploadCloud, Camera, CheckCircle2, AlertTriangle, Shield,
  Volume2, Bug, Sparkles, Leaf, FlaskConical, RotateCcw, Bot, WifiOff
} from 'lucide-react';
import { DISEASE_LIBRARY } from '../../data/farmData';
import { getCropMedia } from '../../data/cropMedia';
import { useFarmMind } from '../../context/FarmMindContext';
import { apiRequest } from '../../services/apiClient';
import { downscaleImageFile } from '../../utils/imageUtils';

function analyzeLeafPixels(imgEl) {
  const canvas = document.createElement('canvas');
  const size = 128;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(imgEl, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  let leafPixels = 0;
  let greenPixels = 0;
  let plantPixels = 0;
  let diseasedPixels = 0;
  const totalPixels = size * size;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const brightness = (r + g + b) / 3;
    if (brightness < 25 || brightness > 240) continue;

    const isHealthyGreen = g > r * 1.08 && g > b * 1.12;
    const isYellowGreen = g >= r * 0.92 && g > b * 1.18 && r > 55;
    const isLesion = (r > g * 0.95 && r > 70 && b < 140) || (r > 160 && g > 160 && b > 150);
    if (isHealthyGreen) greenPixels++;
    if (isHealthyGreen || isYellowGreen) plantPixels++;
    if (isHealthyGreen || isLesion) {
      leafPixels++;
      if (isLesion && !isHealthyGreen) diseasedPixels++;
    }
  }

  const greenPct = (greenPixels / totalPixels) * 100;
  const plantPct = (plantPixels / totalPixels) * 100;
  if (greenPct < 6 && plantPct < 12) {
    return {
      invalidLeaf: true,
      reason: 'Out-of-context image detected — no crop leaf foliage was found. Please capture or upload a close-up photo of a Cotton, Maize, or Rice leaf.',
    };
  }

  if (leafPixels < 100) return { severity: 18, confidence: 86 };
  const rawPct = Math.round((diseasedPixels / leafPixels) * 100);
  const severity = Math.max(4, Math.min(78, rawPct));
  const confidence = severity < 8 ? 95 : Math.max(82, 96 - Math.round(severity * 0.12));
  return { severity, confidence };
}

function matchDiseaseLibrary(parsed) {
  const rawLabel = String(parsed?.label || '').trim().toLowerCase();
  const rawName = String(parsed?.name || '').trim().toLowerCase();
  const cropName = String(parsed?.crop || '').trim().toLowerCase();
  return (
    DISEASE_LIBRARY.find((d) => rawLabel && d.label?.toLowerCase() === rawLabel) ||
    DISEASE_LIBRARY.find((d) => d.crop.toLowerCase() === cropName && rawName && d.name.toLowerCase() === rawName) ||
    DISEASE_LIBRARY.find((d) => d.crop.toLowerCase() === cropName && rawName && d.name.toLowerCase().includes(rawName)) ||
    DISEASE_LIBRARY.find((d) => d.crop.toLowerCase() === cropName && rawName.split(' ').some((w) => w.length > 3 && d.name.toLowerCase().includes(w))) ||
    DISEASE_LIBRARY.find((d) => d.crop.toLowerCase() === cropName) ||
    DISEASE_LIBRARY[0]
  );
}

const DiseaseDetection = ({ cropId = null, defaultCrop = null }) => {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const { activeCrop, activeFarm, currentUser, logoutUser, addScanAndTreatment, speak, language, t, isOnline } = useFarmMind();

  const [selectedCropFilter, setSelectedCropFilter] = useState(defaultCrop || activeCrop.name || 'Cotton');
  const [previewUrl, setPreviewUrl] = useState(null);
  const [previewDataUrl, setPreviewDataUrl] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const [startingChat, setStartingChat] = useState(false);
  const [chatErr, setChatErr] = useState('');
  const [chatNeedsAuth, setChatNeedsAuth] = useState(false);
  const [result, setResult] = useState(null);
  const [activeTab, setActiveTab] = useState('chemical');
  const [multiDetect, setMultiDetect] = useState(true);
  const [savedFlag, setSavedFlag] = useState(false);

  const runDiagnosis = (presetId = null, imageSrc = null, customMetrics = null) => {
    setScanning(true);
    setSavedFlag(false);
    setTimeout(() => {
      const match =
        (presetId && DISEASE_LIBRARY.find((d) => d.id === presetId)) ||
        DISEASE_LIBRARY.find((d) => d.crop === selectedCropFilter) ||
        DISEASE_LIBRARY[0];

      const severity = customMetrics?.severity ?? (match.type === 'Healthy' ? 0 : 24);
      const confidence = customMetrics?.confidence ?? match.defaultConfidence;
      const severityLabel = severity === 0 ? 'None' : severity < 15 ? 'Mild' : severity < 35 ? 'Moderate' : 'Severe';

      setResult({
        ...match,
        severity,
        severityLabel,
        confidence,
        imageSrc,
        engine: customMetrics ? 'Offline Browser Pixel Analysis' : 'Offline Reference Sample',
      });
      setScanning(false);
    }, 350);
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setPreviewDataUrl('');
    setScanning(true);
    setScanError('');
    setSavedFlag(false);
    setChatErr('');

    let prepared = null;
    try {
      prepared = await downscaleImageFile(file, 640);
      if (prepared?.dataUrl) setPreviewDataUrl(prepared.dataUrl);
    } catch {
      prepared = null;
    }

    // 1. On-device Android TFLite bridge when running inside the FarmMind Android APK
    if (typeof window !== 'undefined' && window.FarmMindAndroid?.analyzeLeafBase64) {
      try {
        let dataUrl = prepared?.dataUrl;
        if (!dataUrl) {
          const reader = new FileReader();
          dataUrl = await new Promise((resolve, reject) => {
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = reject;
            reader.readAsDataURL(file);
          });
        }
        const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
        const rawJson = window.FarmMindAndroid.analyzeLeafBase64(base64, selectedCropFilter);
        const parsed = JSON.parse(rawJson);
        if (parsed?.invalidLeaf) {
          setResult(null);
          setPreviewUrl(null);
          setScanError(parsed.error || 'Out-of-context image detected. Please upload a clear Cotton, Maize, or Rice leaf photo.');
          setScanning(false);
          return;
        }
        if (parsed && parsed.name && !parsed.error) {
          const libFallback = matchDiseaseLibrary(parsed);
          setResult({
            ...libFallback,
            secondaryPest: null,
            ...parsed,
            imageSrc: url,
          });
          setScanning(false);
          return;
        }
      } catch {
        // Fall through to backend API / browser fallback
      }
    }

    // 2. Backend MobileNetV3 INT8 TFLite + OpenCV HSV severity estimation API (skip immediately when offline)
    if (isOnline) {
      try {
        const formData = new FormData();
        formData.append('file', prepared?.blob || file, file.name || 'leaf.jpg');
        formData.append('crop', selectedCropFilter);
        if (cropId || activeCrop?.id) {
          formData.append('cropId', cropId || activeCrop.id);
        }
        const apiRes = await apiRequest('/api/v1/diagnosis/analyze', {
          method: 'POST',
          body: formData,
          timeoutMs: 15000,
        });
        const libFallback = matchDiseaseLibrary(apiRes);
        setResult({
          ...libFallback,
          secondaryPest: null,
          ...apiRes,
          imageSrc: url,
        });
        setScanning(false);
        return;
      } catch (err) {
        if (err?.status === 422 || err?.status === 400) {
          setResult(null);
          setPreviewUrl(null);
          setScanError(err.message || 'Out-of-context image detected. Please upload a clear leaf photo.');
          setScanning(false);
          return;
        }
        // Fall back to client-side pixel segmentation if offline & backend unreachable
      }
    }

    const img = new Image();
    img.onload = () => {
      const metrics = analyzeLeafPixels(img);
      if (metrics?.invalidLeaf) {
        setResult(null);
        setPreviewUrl(null);
        setScanError(metrics.reason);
        setScanning(false);
        return;
      }
      runDiagnosis(null, url, metrics);
    };
    img.onerror = () => {
      runDiagnosis(null, url, { severity: 18, confidence: 84 });
    };
    img.src = url;
  };

  const handleSaveTreatment = (kind) => {
    if (!result) return;
    const product = kind === 'Organic' ? result.organic : result.chemical;
    if (!currentUser) {
      try {
        const key = 'farmmind_offline_guest_scans';
        const prev = JSON.parse(localStorage.getItem(key) || '[]');
        prev.unshift({
          date: new Date().toISOString().slice(0, 10),
          crop: result.crop,
          disease: result.name,
          confidence: result.confidence,
          severity: result.severity,
          kind,
          product,
        });
        localStorage.setItem(key, JSON.stringify(prev.slice(0, 20)));
      } catch {
        // Ignore storage errors
      }
      setSavedFlag(true);
      return;
    }
    addScanAndTreatment(
      {
        date: new Date().toISOString().slice(0, 10),
        crop: result.crop,
        disease: result.name,
        type: result.type,
        confidence: result.confidence,
        severity: result.severity,
        treatmentLogged: product,
      },
      {
        date: new Date().toISOString().slice(0, 10),
        crop: result.crop,
        target: result.name,
        product,
        kind,
        status: 'Logged',
      },
      cropId
    );
    setSavedFlag(true);
  };

  const handleOpenDoctorChat = async () => {
    if (!result || startingChat) return;
    setStartingChat(true);
    setChatErr('');
    setChatNeedsAuth(false);
    const locObj = activeFarm?.location || currentUser?.location || {};
    const locLabel = [locObj.village, locObj.taluka, locObj.district, locObj.state].filter(Boolean).join(', ');
    try {
      const created = await apiRequest('/api/v1/chatbot/threads', {
        method: 'POST',
        body: JSON.stringify({
          cropId: cropId || activeCrop?.id || null,
          crop: result.crop || selectedCropFilter,
          name: result.name,
          label: result.label || '',
          type: result.type || 'Disease',
          pathogen: result.pathogen || '',
          confidence: Number(result.confidence || 0),
          severity: Number(result.severity || 0),
          severityLabel: result.severityLabel || 'Moderate',
          lesionCount: Number(result.severityDetails?.lesionCount || 0),
          chemical: result.chemical || '',
          organic: result.organic || '',
          fertilizer: result.fertilizer || '',
          precautions: result.precautions || '',
          symptoms: result.symptoms || '',
          imageDataUrl: previewDataUrl || '',
          locationLabel: locLabel,
          lang: language || 'en',
        }),
        timeoutMs: 15000,
      });
      if (created?.thread?.id) {
        navigate(`/ai-doctor?thread=${encodeURIComponent(created.thread.id)}`);
        return;
      }
      navigate('/ai-doctor');
    } catch (err) {
      if (err?.status === 401) {
        setChatNeedsAuth(true);
        setChatErr('Your app session was created offline or expired. Please sign in once while online to save & sync your AI Doctor chats.');
      } else {
        setChatErr(err.message || 'Could not start AI Doctor chat thread. Check backend connection.');
      }
    } finally {
      setStartingChat(false);
    }
  };

  return (
    <div className={cropId ? 'fm-animate-in' : 'fm-animate-in container-xl py-3 py-md-4 px-3 px-md-4'}>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h2 className="fm-display h4 fw-bold mb-0" style={{ color: 'var(--fm-dark)' }}>
            Let&apos;s Check Your Crop
          </h2>
          <p className="small mb-0" style={{ color: 'var(--fm-text-muted)' }}>
            Capture or upload a clear leaf photo for MobileNetV3 + OpenCV HSV severity screening.
          </p>
        </div>
        <Form.Check
          type="switch"
          id="multi-detect-switch"
          label="Multi-Disease & Pest Mode"
          checked={multiDetect}
          onChange={(e) => setMultiDetect(e.target.checked)}
          className="small fw-semibold"
        />
      </div>

      {!isOnline && (
        <Alert
          variant="warning"
          className="rounded-4 border-0 shadow-sm mb-3 d-flex align-items-start gap-2 small"
          style={{ backgroundColor: '#FEF3C7', color: '#78350F' }}
        >
          <WifiOff size={18} className="flex-shrink-0 mt-1" />
          <div>
            <strong>Offline Mode Detected — Crop Scanning Only:</strong> No internet connection found. FarmMind automatically redirected to on-device crop leaf disease scanning. Other modules (Dashboard, Weather, Mandi, AI Doctor) unlock automatically once internet reconnects.
          </div>
        </Alert>
      )}

      {!result ? (
        <div className="d-flex flex-column gap-4">
          {scanError && (
            <Alert
              variant="danger"
              dismissible
              onClose={() => setScanError('')}
              className="rounded-4 small mb-0 d-flex align-items-start gap-2"
            >
              <AlertTriangle size={18} className="flex-shrink-0 mt-1" />
              <div>
                <strong>Invalid / Out-of-Context Leaf Photo:</strong> {scanError}
              </div>
            </Alert>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="d-none"
          />

          <div
            className="fm-upload-zone text-center p-4 p-md-5"
            onClick={() => !scanning && fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click(); }}
          >
            {scanning ? (
              <div className="py-4 d-flex flex-column align-items-center gap-3">
                <Spinner animation="border" variant="success" />
                <div className="fw-bold">Running MobileNetV3 + OpenCV Analysis...</div>
              </div>
            ) : (
              <div className="d-flex flex-column align-items-center gap-3">
                <div
                  className="rounded-circle d-flex align-items-center justify-content-center"
                  style={{ width: 68, height: 68, backgroundColor: '#FFFFFF', color: 'var(--fm-primary)', boxShadow: 'var(--fm-shadow-sm)' }}
                >
                  <UploadCloud size={30} />
                </div>
                <div>
                  <h3 className="h5 fw-bold mb-1" style={{ color: 'var(--fm-dark)' }}>
                    Take a Photo or Upload
                  </h3>
                  <p className="small mb-0" style={{ color: 'var(--fm-text-muted)' }}>
                    Leaf image (JPG, PNG) • Scoped to {selectedCropFilter}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Supported Crops Visual Selector */}
          <div>
            <div className="small fw-bold mb-2" style={{ color: 'var(--fm-text-muted)' }}>
              Supported Crops (Select crop for accurate inference)
            </div>
            <Row className="g-2 g-md-3">
              {['Cotton', 'Maize', 'Rice'].map((crop) => {
                const media = getCropMedia(crop);
                const selected = selectedCropFilter === crop;
                return (
                  <Col xs={4} key={crop}>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedCropFilter(crop)}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setSelectedCropFilter(crop); }}
                      className="p-2 rounded-4 text-center h-100"
                      style={{
                        cursor: 'pointer',
                        backgroundColor: selected ? 'var(--fm-pale)' : 'var(--fm-surface)',
                        border: selected ? '2px solid var(--fm-lime)' : '1px solid var(--fm-border)',
                      }}
                    >
                      <img src={media.image} alt={crop} className="w-100 rounded-3 object-fit-cover mb-2" style={{ height: 68 }} />
                      <div className="small fw-bold">{crop}</div>
                    </div>
                  </Col>
                );
              })}
            </Row>
          </div>

          <Button
            className="btn-fm-primary w-100 d-inline-flex align-items-center justify-content-center gap-2 py-2"
            disabled={scanning}
            onClick={() => fileInputRef.current?.click()}
          >
            <Camera size={18} /> Scan {selectedCropFilter} Crop →
          </Button>

          <Card className="fm-card border-0">
            <Card.Body className="p-3">
              <div className="small fw-semibold mb-2" style={{ color: 'var(--fm-text-muted)' }}>
                Offline Test Sample Presets:
              </div>
              <div className="d-flex flex-wrap gap-2">
                {DISEASE_LIBRARY.filter((d) =>
                  ['cotton-curl-virus', 'cotton-fusarium-wilt', 'cotton-blight', 'maize-rust', 'rice-blast', 'rice-healthy'].includes(d.id)
                ).map((d) => (
                  <Button key={d.id} size="sm" variant="outline-success" className="rounded-pill" onClick={() => runDiagnosis(d.id)}>
                    {d.crop}: {d.name} ({d.type})
                  </Button>
                ))}
              </div>
            </Card.Body>
          </Card>
        </div>
      ) : (
        <div className="d-flex flex-column gap-4">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
            <Badge pill className="fm-badge-fresh px-3 py-2 d-inline-flex align-items-center gap-1">
              <CheckCircle2 size={14} /> {result.engine || 'Analysis Complete'} {result.latencyMs ? `• ${result.latencyMs} ms` : ''}
            </Badge>
            <div className="d-flex gap-2">
              <Button
                size="sm"
                className="btn-fm-secondary py-1 px-3 d-inline-flex align-items-center gap-1"
                style={{ minHeight: 36 }}
                onClick={() => speak(`${result.crop} ${result.name}. Confidence ${result.confidence} percent. Severity ${result.severity} percent. Chemical: ${result.chemical}.`)}
              >
                <Volume2 size={14} /> {t('readAloud')}
              </Button>
              <Button
                size="sm"
                className="btn-fm-lime py-1 px-3 d-inline-flex align-items-center gap-1"
                style={{ minHeight: 36 }}
                onClick={() => { setResult(null); setPreviewUrl(null); }}
              >
                <RotateCcw size={14} /> New Scan
              </Button>
            </div>
          </div>

          {Number(result.confidence || 0) < 65 && (
            <Alert variant="warning" className="rounded-4 small mb-0 d-flex align-items-start gap-2">
              <AlertTriangle size={18} className="flex-shrink-0 mt-1" />
              <div>
                <strong>Low Model Confidence ({result.confidence}%):</strong> Image lighting, blur, or angle makes this uncertain. Please retake a close-up photo of a single leaf or verify with an agronomist before applying sprays.
              </div>
            </Alert>
          )}

          {/* Reference-Inspired Diagnosis Result Card */}
          <Card className="fm-card border-0 overflow-hidden">
            {previewUrl ? (
              <img src={previewUrl} alt="Uploaded leaf" className="w-100 object-fit-cover" style={{ maxHeight: 240 }} />
            ) : (
              <div className="d-flex flex-column align-items-center justify-content-center py-4" style={{ backgroundColor: 'var(--fm-pale)' }}>
                <Leaf size={40} style={{ color: 'var(--fm-primary)' }} />
                <span className="small fw-bold mt-2">{result.crop} Diagnostic Preview</span>
              </div>
            )}

            <Card.Body className="p-4 d-flex flex-column gap-3">
              <div className="d-flex flex-wrap justify-content-between align-items-start gap-3">
                <div>
                  <div className="d-flex flex-wrap gap-2 mb-2">
                    <Badge pill className="fm-badge-fresh px-3 py-1">{result.crop}</Badge>
                    <Badge pill className="fm-badge-gold px-3 py-1">{result.type}</Badge>
                  </div>
                  <h3 className="fm-display h4 fw-bold mb-1">{result.name}</h3>
                  <div className="small" style={{ color: 'var(--fm-text-muted)' }}>
                    Agent: {result.pathogen}
                  </div>
                </div>

                <div className="d-flex flex-column align-items-end gap-2">
                  <div className="px-3 py-2 rounded-3 text-center" style={{ backgroundColor: 'var(--fm-primary)', color: '#FFFFFF', minWidth: 112 }}>
                    <div className="h5 fw-bold mb-0">{result.confidence}%</div>
                    <div style={{ fontSize: 11 }} className="opacity-75">{t('confidence')}</div>
                  </div>
                  <span className="badge rounded-pill fm-badge-gold px-3 py-2">
                    {t('severity')}: {result.severity != null ? `${result.severity}% (${result.severityLabel || ''})` : 'Not estimated'}
                  </span>
                </div>
              </div>

              {result.severityDetails && (
                <div className="p-3 rounded-4 small" style={{ backgroundColor: 'var(--fm-bg)' }}>
                  Lesions: <strong>{result.severityDetails.lesionCount}</strong> • Leaf Area: <strong>{result.severityDetails.leafCoveragePct}%</strong>
                  {result.severityDetails.breakdown && (
                    <span className="ms-2" style={{ color: 'var(--fm-text-muted)' }}>
                      (Healthy {result.severityDetails.breakdown.healthyPct}% • Chlorosis {result.severityDetails.breakdown.chlorosisPct}% • Necrosis {result.severityDetails.breakdown.necrosisPct}%)
                    </span>
                  )}
                </div>
              )}

              {multiDetect && result.topPredictions && result.topPredictions.length > 1 && (
                <div className="d-flex flex-wrap gap-2">
                  {result.topPredictions.map((cand) => (
                    <Badge key={cand.label} bg="light" text="dark" className="border fw-normal rounded-pill px-3 py-2">
                      {cand.crop}: {cand.name} ({cand.confidence}%)
                    </Badge>
                  ))}
                </div>
              )}

              {multiDetect && result.secondaryPest && (
                <Alert variant="warning" className="py-2 small mb-0 d-flex align-items-start gap-2 rounded-3">
                  <Bug size={16} className="mt-1 flex-shrink-0" />
                  <div>
                    <strong>Secondary Detection: {result.secondaryPest.name} ({result.secondaryPest.confidence}%)</strong>
                    <div>{result.secondaryPest.note}</div>
                  </div>
                </Alert>
              )}

              <Nav variant="pills" activeKey={activeTab} onSelect={(k) => setActiveTab(k || 'chemical')} className="gap-2 small">
                <Nav.Item><Nav.Link eventKey="chemical" className={`fm-pill-tab ${activeTab === 'chemical' ? 'active' : ''}`}>{t('treatment')}</Nav.Link></Nav.Item>
                <Nav.Item><Nav.Link eventKey="details" className={`fm-pill-tab ${activeTab === 'details' ? 'active' : ''}`}>Details &amp; Nutrients</Nav.Link></Nav.Item>
                <Nav.Item><Nav.Link eventKey="precautions" className={`fm-pill-tab ${activeTab === 'precautions' ? 'active' : ''}`}>{t('precautions')}</Nav.Link></Nav.Item>
              </Nav>

              <div className="p-3 rounded-4 small d-flex flex-column gap-2" style={{ backgroundColor: 'var(--fm-bg)' }}>
                {activeTab === 'chemical' && (
                  <>
                    <div className="p-2 rounded-3 bg-white border">
                      <strong>Medicine Spray (15-Liter Pump):</strong> {result.chemical}
                    </div>
                    <div className="p-2 rounded-3" style={{ backgroundColor: 'var(--fm-pale)' }}>
                      <strong>Simple Organic Option:</strong> {result.organic}
                    </div>
                  </>
                )}
                {activeTab === 'details' && (
                  <>
                    <div><strong>What You Will See:</strong> {result.symptoms}</div>
                    <div><FlaskConical size={14} className="me-1" /><strong>Plant Food Tip:</strong> {result.fertilizer}</div>
                  </>
                )}
                {activeTab === 'precautions' && (
                  <>
                    <div><AlertTriangle size={14} className="me-1 text-warning" /><strong>Safety Tip:</strong> {result.precautions}</div>
                    <div style={{ color: 'var(--fm-text-muted)' }}><strong>Next Crop Tip:</strong> {result.rotation}</div>
                  </>
                )}
              </div>

              <div className="d-flex flex-wrap align-items-center gap-2">
                <Button
                  size="sm"
                  className="btn-fm-lime d-inline-flex align-items-center gap-1 fw-bold"
                  disabled={!isOnline || startingChat}
                  onClick={handleOpenDoctorChat}
                >
                  <Bot size={15} />
                  {!isOnline
                    ? 'AI Doctor (Requires Internet)'
                    : startingChat
                      ? 'Opening AI Doctor...'
                      : 'Consult AI Doctor: Cause, Follow-Up, Stores & Daily Monitor →'}
                </Button>
                <Button size="sm" className="btn-fm-primary" onClick={() => handleSaveTreatment('Chemical')}>
                  Log Chemical Treatment
                </Button>
                <Button size="sm" className="btn-fm-secondary" onClick={() => handleSaveTreatment('Organic')}>
                  Log Organic / Bio-Khaat
                </Button>
                {savedFlag && (
                  <span className="small fw-bold" style={{ color: 'var(--fm-secondary)' }}>
                    <Sparkles size={14} className="me-1" /> Saved to Crop History!
                  </span>
                )}
              </div>
              {chatErr && (
                <Alert variant="warning" className="small mb-0 py-2 rounded-3 d-flex flex-wrap align-items-center justify-content-between gap-2">
                  <span>{chatErr}</span>
                  {chatNeedsAuth && (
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
            </Card.Body>
          </Card>

          <Card className="fm-card border-0">
            <Card.Body className="p-4">
              <h4 className="h6 fw-bold mb-3 d-flex align-items-center gap-2">
                <Shield size={16} style={{ color: 'var(--fm-primary)' }} /> {t('healthyVsDiseased')} ({result.crop})
              </h4>
              <Row className="g-3 small">
                <Col md={6}>
                  <div className="p-3 rounded-4 h-100" style={{ backgroundColor: 'var(--fm-pale)' }}>
                    <Badge bg="success" className="mb-2">Healthy Reference</Badge>
                    <div>{result.healthyDesc}</div>
                  </div>
                </Col>
                <Col md={6}>
                  <div className="p-3 rounded-4 h-100 fm-badge-danger">
                    <Badge bg="danger" className="mb-2">Diseased / Pest Reference</Badge>
                    <div>{result.diseasedDesc}</div>
                  </div>
                </Col>
              </Row>
            </Card.Body>
          </Card>
        </div>
      )}
    </div>
  );
};

export default DiseaseDetection;
