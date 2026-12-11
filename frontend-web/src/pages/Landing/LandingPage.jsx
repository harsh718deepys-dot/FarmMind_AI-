import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Container, Row, Col, Navbar, Nav, Button, Card, Accordion, ButtonGroup
} from 'react-bootstrap';
import {
  Sprout, ScanLine, ShieldCheck, CloudRain, WifiOff, Users,
  TrendingUp, ArrowRight, CheckCircle2, Droplets, Calendar, HelpCircle, Bot, Sparkles
} from 'lucide-react';
import { useFarmMind } from '../../context/FarmMindContext';
import { getCropMedia } from '../../data/cropMedia';
import landingHeroImg from '../../assets/landing-farmland.jpg';
import maizeScanImg from '../../assets/maize-scan.jpg';

const LANDING_COPY = {
  en: {
    nav_home: 'Home',
    nav_features: 'Features',
    nav_crops: 'Crops',
    nav_how: 'How It Works',
    nav_faq: 'FAQ',
    login: 'Login',
    get_started: 'Get Started',
    explore: 'Explore Features',
    hero_badge: 'Offline-First Agricultural Intelligence',
    hero_line1: 'YOUR FARM.',
    hero_line2: 'SMARTER.',
    hero_line3: 'GROWTH.',
    hero_sub: 'Detect crop diseases, monitor growth and make smarter farming decisions with AI-powered intelligence, even without internet.',
    chip1: 'AI Disease Detection',
    chip2: 'Crop Growth Tracking',
    chip3: 'Smart Farming Assistant',
    feat_title: 'Everything Your Farm Needs, in One Companion',
    feat_sub: 'Minimal, farmer-ready screens built for fast field decisions — on-device AI, Bio-Khaat recipes, live weather, and mandi rates.',
    how_title: 'How FarmMind AI Works',
    crops_title: 'Focused on Cotton, Maize & Rice',
    offline_title: 'Works Even Without Mobile Data',
    offline_sub: 'Core leaf disease screening, crop profiles, and treatment guides run right on your phone. Live weather, mandi prices, and cloud records sync automatically once connectivity returns.',
    faq_title: 'Frequently Asked Questions',
    cta_title: 'Ready to Protect Your Next Harvest?',
    cta_sub: 'Create your farmer account, register your farm, and add your crop profiles in minutes.',
  },
  hi: {
    nav_home: 'होम',
    nav_features: 'सुविधाएँ',
    nav_crops: 'फसलें',
    nav_how: 'कैसे काम करता है',
    nav_faq: 'सवाल-जवाब',
    login: 'लॉगिन',
    get_started: 'शुरू करें',
    explore: 'सुविधाएँ देखें',
    hero_badge: 'ऑफ़लाइन-फ़र्स्ट कृषि इंटेलिजेंस',
    hero_line1: 'आपका खेत।',
    hero_line2: 'स्मार्ट निर्णय।',
    hero_line3: 'बेहतर उपज।',
    hero_sub: 'बिना इंटरनेट के भी AI की मदद से फसल रोग पहचानें, वृद्धि ट्रैक करें और सही खेती निर्णय लें।',
    chip1: 'AI रोग पहचान',
    chip2: 'फसल वृद्धि ट्रैकिंग',
    chip3: 'स्मार्ट कृषि सहायक',
    feat_title: 'आपके खेत की हर ज़रूरत, एक स्मार्ट साथी में',
    feat_sub: 'तेज़ फ़ील्ड निर्णयों के लिए सरल डिज़ाइन — ऑन-डिवाइस AI, जैविक खाद, मौसम और मंडी भाव।',
    how_title: 'FarmMind AI कैसे काम करता है',
    crops_title: 'कपास, मक्का और धान के लिए विशेष मॉडल',
    offline_title: 'बिना इंटरनेट के भी काम करता है',
    offline_sub: 'पत्ती रोग जांच, फसल प्रोफ़ाइल और उपचार गाइड आपके फ़ोन पर रहते हैं। नेटवर्क आने पर मौसम और मंडी डेटा सिंक होता है।',
    faq_title: 'अक्सर पूछे जाने वाले प्रश्न',
    cta_title: 'अपनी अगली फसल की सुरक्षा के लिए तैयार हैं?',
    cta_sub: 'कुछ ही मिनटों में किसान खाता बनाएं, खेत जोड़ें और फसल प्रोफ़ाइल शुरू करें।',
  },
  mr: {
    nav_home: 'मुख्यपृष्ठ',
    nav_features: 'वैशिष्ट्ये',
    nav_crops: 'पिके',
    nav_how: 'कसे कार्य करते',
    nav_faq: 'प्रश्नोत्तरे',
    login: 'लॉगिन',
    get_started: 'सुरू करा',
    explore: 'वैशिष्ट्ये पहा',
    hero_badge: 'ऑफलाइन-फर्स्ट कृषी बुद्धिमत्ता',
    hero_line1: 'तुमचे शेत.',
    hero_line2: 'अधिक स्मार्ट.',
    hero_line3: 'उत्तम वाढ.',
    hero_sub: 'इंटरनेटशिवायही AI च्या मदतीने पिकांचे रोग ओळखा, वाढ तपासा आणि योग्य शेती निर्णय घ्या.',
    chip1: 'AI रोग तपासणी',
    chip2: 'पीक वाढ नोंद',
    chip3: 'स्मार्ट कृषी सहाय्यक',
    feat_title: 'तुमच्या शेताची प्रत्येक गरज, एका स्मार्ट सोबत्यात',
    feat_sub: 'शेतात झटपट निर्णयांसाठी सोपी रचना — ऑन-डिव्हाइस AI, जैविक खते, हवामान व बाजारभाव.',
    how_title: 'FarmMind AI कसे कार्य करते',
    crops_title: 'कापूस, मका आणि भातासाठी विशेष AI',
    offline_title: 'इंटरनेटशिवायही कार्यरत',
    offline_sub: 'मुख्य पान रोग तपासणी, पीक प्रोफाइल आणि उपचार माहिती तुमच्या मोबाईलवर राहते. नेटवर्क मिळताच डेटा सिंक होतो.',
    faq_title: 'नेहमी विचारले जाणारे प्रश्न',
    cta_title: 'तुमचे पुढील पीक सुरक्षित ठेवण्यासाठी तयार आहात का?',
    cta_sub: 'काही मिनिटांत तुमचे शेतकरी खाते तयार करा, शेत नोंदवा आणि पीक प्रोफाइल जोडा.',
  },
};

const LandingPage = () => {
  const navigate = useNavigate();
  const { language, setLanguage } = useFarmMind();
  const [navExpanded, setNavExpanded] = useState(false);
  const c = LANDING_COPY[language] || LANDING_COPY.en;

  const features = [
    { icon: <ScanLine size={22} />, title: 'AI Crop Disease Detection', desc: 'Capture or upload a leaf photo to screen across 22 Cotton, Maize & Rice classes with HSV severity estimation.' },
    { icon: <TrendingUp size={22} />, title: 'Crop Growth Tracking', desc: 'Track sowing dates, growth stage milestones, health logs, and harvest countdowns in individual plot profiles.' },
    { icon: <ShieldCheck size={22} />, title: 'Treatment & Bio-Khaat Guidance', desc: 'Compare targeted chemical dosages alongside verified Jeevamrut, Neemastra, and Agniastra natural recipes.' },
    { icon: <CloudRain size={22} />, title: 'Weather & Spray Advisory', desc: 'Check live Open-Meteo temperature, rain chance, humidity, and wind conditions before every spray.' },
    { icon: <WifiOff size={22} />, title: 'Offline-First Synchronization', desc: 'Keep crop logs, scanner inference, and KB answers usable offline with queued sync confirmation.' },
    { icon: <Users size={22} />, title: 'Mandi Prices, Shops & Experts', desc: 'Check live APMC mandi prices in ₹/quintal, locate agro-shops, and consult agronomy specialists.' },
  ];

  const supportedCrops = [
    { name: 'Cotton', focus: 'Curl Virus, Fusarium Wilt, Bacterial Blight, Aphids, Armyworm, Target Spot', duration: '~160 days' },
    { name: 'Maize', focus: 'Common Rust, Gray Leaf Spot, Northern Leaf Blight & stem stage nutrition', duration: '~105 days' },
    { name: 'Rice', focus: 'Rice Blast, Brown Spot, Bacterial Leaf Blight, Hispa, Dead Heart, Tungro', duration: '~125 days' },
  ];

  const faqs = [
    { q: 'Does FarmMind AI work without an internet connection?', a: 'Yes. Core crop profiles, saved treatment guides, Bio-Khaat recipes, and on-device TFLite leaf disease screening run offline and sync with the backend once connected.' },
    { q: 'Which crops and diseases are supported?', a: 'MobileNetV3 covers 22 balanced Cotton, Maize, and Rice conditions including Cotton Leaf Curl Virus (CLCuV), Fusarium Wilt, Rice Blast, and Common Rust.' },
    { q: 'Can I manage multiple farms or plots?', a: 'Yes. You can register multiple farms with verified State/District/Taluka/Village locations, soil pH, and independent crop profiles.' },
    { q: 'Which languages are supported?', a: 'English, Hindi (हिन्दी), and Marathi (मराठी) with voice read-aloud and voice input support.' },
  ];

  const scrollToSection = (id) => (e) => {
    e?.preventDefault?.();
    setNavExpanded(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div style={{ backgroundColor: 'var(--fm-bg)', color: 'var(--fm-text)' }}>
      {/* Immersive Full-Screen Agricultural Hero */}
      <section
        id="home"
        className="fm-landing-hero d-flex flex-column justify-content-between"
        style={{ backgroundImage: `url(${landingHeroImg})` }}
      >
        <div className="fm-landing-overlay" />

        {/* Responsive Transparent Top Navigation */}
        <Navbar
          expand="lg"
          expanded={navExpanded}
          onToggle={(next) => setNavExpanded(next)}
          variant="dark"
          className="position-relative py-3"
          style={{ zIndex: 5 }}
        >
          <Container>
            <Navbar.Brand
              as="button"
              type="button"
              onClick={scrollToSection('home')}
              className="btn btn-link text-decoration-none p-0 d-flex align-items-center gap-2 fw-bold text-white"
            >
              <span
                className="rounded-3 d-inline-flex align-items-center justify-content-center"
                style={{ width: 40, height: 40, backgroundColor: '#F8F7F1' }}
              >
                <img src="./logo.png" alt="FarmMind AI" style={{ width: 32, height: 32, objectFit: 'contain' }} />
              </span>
              <span className="fm-display fs-5 fw-bold text-white">FarmMind AI</span>
            </Navbar.Brand>

            <Navbar.Toggle aria-controls="landing-nav" className="border-light border-opacity-25" />

            <Navbar.Collapse id="landing-nav">
              <Nav className="mx-auto gap-lg-3 fw-semibold small my-3 my-lg-0">
                <Nav.Link href="#/" onClick={scrollToSection('home')} className="text-white text-opacity-90">{c.nav_home}</Nav.Link>
                <Nav.Link href="#/" onClick={scrollToSection('features')} className="text-white text-opacity-90">{c.nav_features}</Nav.Link>
                <Nav.Link href="#/" onClick={scrollToSection('crops')} className="text-white text-opacity-90">{c.nav_crops}</Nav.Link>
                <Nav.Link href="#/" onClick={scrollToSection('how-it-works')} className="text-white text-opacity-90">{c.nav_how}</Nav.Link>
                <Nav.Link href="#/" onClick={scrollToSection('faq')} className="text-white text-opacity-90">{c.nav_faq}</Nav.Link>
              </Nav>
              <div className="d-flex flex-wrap align-items-center gap-2">
                <ButtonGroup size="sm" aria-label="Language selector">
                  {[
                    { code: 'en', label: 'EN' },
                    { code: 'hi', label: 'हिन्दी' },
                    { code: 'mr', label: 'मराठी' },
                  ].map((l) => (
                    <Button
                      key={l.code}
                      variant={language === l.code ? 'light' : 'outline-light'}
                      className="fw-semibold"
                      style={language === l.code ? { backgroundColor: 'var(--fm-lime)', borderColor: 'var(--fm-lime)', color: 'var(--fm-dark)' } : {}}
                      onClick={() => setLanguage(l.code)}
                    >
                      {l.label}
                    </Button>
                  ))}
                </ButtonGroup>
                <Button
                  variant="outline-light"
                  size="sm"
                  className="rounded-pill px-3 fw-semibold"
                  onClick={() => navigate('/login')}
                >
                  {c.login}
                </Button>
                <Button
                  size="sm"
                  className="btn-fm-lime px-3"
                  style={{ minHeight: 36 }}
                  onClick={() => navigate('/register')}
                >
                  {c.get_started}
                </Button>
              </div>
            </Navbar.Collapse>
          </Container>
        </Navbar>

        {/* Hero Editorial Content + Overlay Feature Labels + Lime CTA */}
        <Container className="position-relative py-4 py-lg-5 my-auto" style={{ zIndex: 3 }}>
          <Row className="align-items-end g-4">
            <Col lg={7}>
              <div className="d-inline-flex align-items-center gap-2 fm-glass-pill rounded-pill px-3 py-2 small fw-semibold mb-3">
                <Sparkles size={14} style={{ color: 'var(--fm-lime)' }} />
                <span>{c.hero_badge}</span>
              </div>

              <h1 className="fm-display fw-extrabold mb-3" style={{ fontSize: 'clamp(2.5rem, 6vw, 4.35rem)', lineHeight: 0.98, letterSpacing: '-0.03em' }}>
                <span className="d-block">{c.hero_line1}</span>
                <span className="d-block">{c.hero_line2}</span>
                <span className="d-block" style={{ color: 'var(--fm-lime)' }}>{c.hero_line3}</span>
              </h1>

              <p className="lead fs-6 text-white text-opacity-90 mb-4" style={{ maxWidth: 520 }}>
                {c.hero_sub}
              </p>

              {/* 3 Compact Feature Overlay Labels */}
              <Row className="g-2 g-md-3 mb-4" style={{ maxWidth: 560 }}>
                {[
                  { icon: <ScanLine size={18} style={{ color: 'var(--fm-lime)' }} />, label: c.chip1 },
                  { icon: <TrendingUp size={18} style={{ color: 'var(--fm-lime)' }} />, label: c.chip2 },
                  { icon: <Bot size={18} style={{ color: 'var(--fm-lime)' }} />, label: c.chip3 },
                ].map((chip) => (
                  <Col xs={4} key={chip.label}>
                    <div className="fm-glass-tile p-2 p-md-3 text-center h-100 d-flex flex-column align-items-center justify-content-center gap-1">
                      {chip.icon}
                      <span style={{ fontSize: 12 }} className="fw-semibold lh-sm">{chip.label}</span>
                    </div>
                  </Col>
                ))}
              </Row>

              <div className="d-flex flex-wrap align-items-center gap-3">
                <Button
                  className="btn-fm-lime d-inline-flex align-items-center gap-3 px-4 py-2"
                  onClick={() => navigate('/register')}
                >
                  <span className="fs-6">{c.get_started}</span>
                  <span
                    className="rounded-circle d-inline-flex align-items-center justify-content-center"
                    style={{ width: 32, height: 32, backgroundColor: 'var(--fm-dark)', color: 'var(--fm-lime)' }}
                  >
                    <ArrowRight size={17} />
                  </span>
                </Button>
                <Button
                  variant="link"
                  onClick={scrollToSection('features')}
                  className="text-white fw-semibold text-decoration-none px-2"
                >
                  {c.explore} ↓
                </Button>
              </div>
            </Col>
          </Row>
        </Container>
      </section>

      {/* Supported Crops Showcase Strip (contrasting cards matching reference) */}
      <section id="crops" className="py-5">
        <Container>
          <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-end gap-2 mb-4">
            <div>
              <span className="badge rounded-pill fm-badge-fresh mb-2 px-3 py-2">Cotton • Maize • Rice</span>
              <h2 className="fm-display fw-bold h2 mb-0" style={{ color: 'var(--fm-primary)' }}>{c.crops_title}</h2>
            </div>
            <Button variant="link" className="p-0 fw-semibold text-decoration-none" style={{ color: 'var(--fm-primary)' }} onClick={() => navigate('/register')}>
              Start a Crop Profile <ArrowRight size={15} />
            </Button>
          </div>

          <Row className="g-3 g-md-4 mb-4">
            {supportedCrops.map((crop) => {
              const media = getCropMedia(crop.name);
              return (
                <Col md={4} key={crop.name}>
                  <div className={`fm-crop-card ${media.cardClass} p-3 h-100 d-flex align-items-center gap-3`} onClick={() => navigate('/register')}>
                    <img src={media.image} alt={crop.name} className="fm-crop-thumb" />
                    <div className="flex-grow-1">
                      <div className="d-flex justify-content-between align-items-center mb-1">
                        <h3 className="h5 fw-bold mb-0">{crop.name}</h3>
                        <span className={`badge rounded-pill ${media.isDark ? 'fm-badge-lime' : 'fm-badge-fresh'}`}>
                          {crop.duration}
                        </span>
                      </div>
                      <p className={`small mb-0 ${media.isDark ? 'text-white text-opacity-75' : ''}`} style={!media.isDark ? { color: 'var(--fm-text-muted)' } : undefined}>
                        {crop.focus}
                      </p>
                    </div>
                  </div>
                </Col>
              );
            })}
          </Row>

          {/* Dark Contrast Offline Architecture Highlight */}
          <div className="fm-dark-card p-4 p-md-5">
            <Row className="g-4 align-items-center">
              <Col lg={7}>
                <span className="badge rounded-pill fm-badge-lime px-3 py-2 mb-3">Offline-First Ready</span>
                <h3 className="fm-display fw-bold h3 text-white mb-2">{c.offline_title}</h3>
                <p className="text-white text-opacity-75 mb-3">{c.offline_sub}</p>
                <div className="d-flex flex-column gap-2 small text-white text-opacity-90">
                  <span className="d-flex align-items-center gap-2"><CheckCircle2 size={16} style={{ color: 'var(--fm-lime)' }} /> On-device MobileNetV3 TFLite leaf disease screening</span>
                  <span className="d-flex align-items-center gap-2"><Droplets size={16} style={{ color: 'var(--fm-lime)' }} /> Saved irrigation, fertilizer schedules &amp; weather advisories</span>
                </div>
              </Col>
              <Col lg={5}>
                <Card className="border-0 rounded-4 overflow-hidden bg-white text-dark">
                  <img src={maizeScanImg} alt="Leaf inspection sample" className="w-100 object-fit-cover" style={{ height: 180 }} />
                  <Card.Body className="p-3 d-flex justify-content-between align-items-center">
                    <div>
                      <div className="small fw-bold" style={{ color: 'var(--fm-secondary)' }}>AI SCANNER</div>
                      <div className="fw-bold small">22 Disease &amp; Pest Classes</div>
                    </div>
                    <Button size="sm" className="btn-fm-lime" style={{ minHeight: 38 }} onClick={() => navigate('/register')}>
                      Try Free →
                    </Button>
                  </Card.Body>
                </Card>
              </Col>
            </Row>
          </div>
        </Container>
      </section>

      {/* Features Grid */}
      <section id="features" className="py-5 bg-white border-top border-bottom">
        <Container>
          <div className="mb-4" style={{ maxWidth: 660 }}>
            <h2 className="fm-display fw-bold h2 mb-2" style={{ color: 'var(--fm-primary)' }}>{c.feat_title}</h2>
            <p className="mb-0" style={{ color: 'var(--fm-text-muted)' }}>{c.feat_sub}</p>
          </div>
          <Row className="g-3 g-md-4">
            {features.map((f) => (
              <Col md={6} lg={4} key={f.title}>
                <Card className="fm-card fm-card-hover h-100">
                  <Card.Body className="p-4 d-flex flex-column gap-3">
                    <div
                      className="rounded-circle d-inline-flex align-items-center justify-content-center"
                      style={{ width: 48, height: 48, backgroundColor: 'var(--fm-pale)', color: 'var(--fm-primary)' }}
                    >
                      {f.icon}
                    </div>
                    <h3 className="h5 fw-bold mb-0">{f.title}</h3>
                    <p className="small mb-0" style={{ color: 'var(--fm-text-muted)' }}>{f.desc}</p>
                  </Card.Body>
                </Card>
              </Col>
            ))}
          </Row>
        </Container>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-5">
        <Container>
          <h2 className="fm-display fw-bold h2 mb-4" style={{ color: 'var(--fm-primary)' }}>{c.how_title}</h2>
          <Row className="g-3 g-md-4">
            {[
              { step: '01', icon: <Sprout size={20} />, title: 'Register Farm & Crop', desc: 'Set your verified village location, soil type, and add dedicated profiles for Cotton, Maize, or Rice.' },
              { step: '02', icon: <ScanLine size={20} />, title: 'Check Crop Leaf', desc: 'Take or upload a leaf photo inside your crop profile to run MobileNetV3 + HSV severity scoring.' },
              { step: '03', icon: <ShieldCheck size={20} />, title: 'Compare Guidance', desc: 'Review chemical sprays alongside organic Bio-Khaat recipes, weather rules, and precautions.' },
              { step: '04', icon: <Calendar size={20} />, title: 'Track Until Harvest', desc: 'Log irrigation, fertilizer dates, tasks, and follow-up scans right through harvest.' },
            ].map((s) => (
              <Col sm={6} lg={3} key={s.step}>
                <Card className="fm-card h-100">
                  <Card.Body className="p-4 d-flex flex-column gap-2">
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <span
                        className="rounded-circle d-inline-flex align-items-center justify-content-center"
                        style={{ width: 42, height: 42, backgroundColor: 'var(--fm-primary)', color: '#FFFFFF' }}
                      >
                        {s.icon}
                      </span>
                      <span className="fm-display fw-bold fs-5" style={{ color: 'var(--fm-secondary)' }}>{s.step}</span>
                    </div>
                    <h3 className="h6 fw-bold mb-0">{s.title}</h3>
                    <p className="small mb-0" style={{ color: 'var(--fm-text-muted)' }}>{s.desc}</p>
                  </Card.Body>
                </Card>
              </Col>
            ))}
          </Row>
        </Container>
      </section>

      {/* FAQ */}
      <section id="faq" className="py-5 bg-white border-top">
        <Container style={{ maxWidth: 860 }}>
          <h2 className="fm-display fw-bold h2 mb-4 text-center" style={{ color: 'var(--fm-primary)' }}>
            <HelpCircle size={24} className="me-2" />{c.faq_title}
          </h2>
          <Accordion defaultActiveKey="0">
            {faqs.map((f, idx) => (
              <Accordion.Item eventKey={String(idx)} key={f.q} className="mb-2 border rounded-4 overflow-hidden">
                <Accordion.Header className="fw-semibold">{f.q}</Accordion.Header>
                <Accordion.Body className="small" style={{ color: 'var(--fm-text-muted)' }}>{f.a}</Accordion.Body>
              </Accordion.Item>
            ))}
          </Accordion>
        </Container>
      </section>

      {/* Final CTA + Footer */}
      <section className="py-5">
        <Container>
          <div className="fm-dark-card text-center p-4 p-md-5">
            <h2 className="fm-display fw-bold h2 text-white mb-2">{c.cta_title}</h2>
            <p className="text-white text-opacity-75 mb-4">{c.cta_sub}</p>
            <Button className="btn-fm-lime px-4" onClick={() => navigate('/register')}>
              {c.get_started} <ArrowRight size={18} className="ms-1" />
            </Button>
          </div>
        </Container>
      </section>

      <footer className="bg-white border-top py-4">
        <Container className="d-flex flex-column flex-md-row justify-content-between align-items-center gap-3 small" style={{ color: 'var(--fm-text-muted)' }}>
          <div className="d-flex align-items-center gap-2 fw-bold" style={{ color: 'var(--fm-primary)' }}>
            <img src="./logo.png" alt="FarmMind AI" style={{ width: 22, height: 22, objectFit: 'contain' }} /> FarmMind AI — Cotton • Maize • Rice
          </div>
          <div className="d-flex gap-3">
            <button type="button" onClick={scrollToSection('features')} className="btn btn-link p-0 small text-decoration-none text-reset">Features</button>
            <button type="button" onClick={scrollToSection('how-it-works')} className="btn btn-link p-0 small text-decoration-none text-reset">How It Works</button>
            <button type="button" onClick={scrollToSection('faq')} className="btn btn-link p-0 small text-decoration-none text-reset">FAQ</button>
            <span>contact@farmmind.example</span>
          </div>
          <div>© 2026 FarmMind AI</div>
        </Container>
      </footer>
    </div>
  );
};

export default LandingPage;
