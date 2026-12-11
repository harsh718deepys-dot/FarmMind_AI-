import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Container, Row, Col, Card, Nav, Button, Form, Badge, Alert } from 'react-bootstrap';
import {
  Phone, Video, MapPin, MessageSquare, Send, Users, Search,
  Navigation, PhoneOff, Mic, MicOff, Edit3
} from 'lucide-react';
import { AGRO_SHOPS, EXPERTS_LIST } from '../../data/farmData';
import { useFarmMind } from '../../context/FarmMindContext';
import { isMapsConfigured, findNearbyAgroShops, getGoogleMapsDirectionsUrl } from '../../services/mapsService';
import { geocodeLocation } from '../../services/weatherService';
import { isAgoraConfigured, createAgoraClient, joinConsultationRoom, leaveConsultationRoom } from '../../services/agoraService';
import { SectionHeader } from '../../components/ui/FarmUI';

const Experts = ({ initialTab = 'experts' }) => {
  const navigate = useNavigate();
  const { communityPosts, addCommunityPost, activeCrop, activeFarm, currentUser } = useFarmMind();
  const [selectedTab, setSelectedTab] = useState(null);
  const tab = selectedTab || initialTab;

  const [postText, setPostText] = useState('');
  const [shopSearch, setShopSearch] = useState('');
  const [callBanner, setCallBanner] = useState('');

  // Google Maps state
  const mapContainerRef = useRef(null);
  const [liveShops, setLiveShops] = useState(null);
  const [mapsLoading, setMapsLoading] = useState(false);
  const [mapsError, setMapsError] = useState('');

  // Agora RTC state
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const agoraSessionRef = useRef(null);
  const [inCall, setInCall] = useState(false);
  const [callExpertName, setCallExpertName] = useState('');
  const [micMuted, setMicMuted] = useState(false);

  const handlePost = (e) => {
    e.preventDefault();
    if (!postText.trim()) return;
    addCommunityPost(postText.trim(), activeCrop.name);
    setPostText('');
  };

  const handleSearchGoogleMaps = async () => {
    setMapsError('');
    if (!isMapsConfigured()) {
      setMapsError('Google Maps API key (VITE_GOOGLE_MAPS_API_KEY) is not configured in .env. Showing offline reference shops with Google Maps Directions links.');
      return;
    }
    setMapsLoading(true);
    try {
      const locObj = activeFarm?.location || currentUser?.location;
      const searchPlace = [locObj?.village || activeFarm?.village || currentUser?.village, locObj?.taluka, locObj?.district, locObj?.state]
        .filter(Boolean)
        .join(', ');
      let lat = locObj?.latitude;
      let lng = locObj?.longitude;
      if (lat == null || lng == null) {
        const geo = await geocodeLocation(locObj || searchPlace || 'Pune');
        lat = geo.latitude;
        lng = geo.longitude;
      }
      const places = await findNearbyAgroShops(mapContainerRef.current, {
        latitude: lat,
        longitude: lng,
        keyword: `${shopSearch || 'fertilizer pesticide agriculture shop'} ${searchPlace || ''}`.trim(),
      });
      setLiveShops(places);
    } catch (err) {
      setMapsError(err.message);
    } finally {
      setMapsLoading(false);
    }
  };

  const handleStartAgoraCall = async (expert) => {
    setCallBanner('');
    if (!isAgoraConfigured()) {
      setCallBanner(`Agora App ID (VITE_AGORA_APP_ID) is not configured in .env. Use direct phone dialer (${expert.phone}) or add your Agora App ID.`);
      return;
    }
    try {
      const client = createAgoraClient();
      const tracks = await joinConsultationRoom({
        client,
        channel: `farmmind-expert-${expert.id}`,
        localVideoContainer: localVideoRef.current,
        onRemoteUser: (user, mediaType) => {
          if (mediaType === 'video' && remoteVideoRef.current) {
            user.videoTrack?.play(remoteVideoRef.current);
          }
          if (mediaType === 'audio') {
            user.audioTrack?.play();
          }
        },
      });
      agoraSessionRef.current = { client, ...tracks };
      setCallExpertName(expert.name);
      setInCall(true);
    } catch (err) {
      setCallBanner(`Could not start Agora call: ${err.message}`);
    }
  };

  const handleEndAgoraCall = async () => {
    if (agoraSessionRef.current) {
      await leaveConsultationRoom(agoraSessionRef.current);
      agoraSessionRef.current = null;
    }
    setInCall(false);
    setMicMuted(false);
  };

  const toggleMic = async () => {
    const mic = agoraSessionRef.current?.micTrack;
    if (!mic) return;
    await mic.setEnabled(micMuted);
    setMicMuted(!micMuted);
  };

  const shopsToDisplay = liveShops || AGRO_SHOPS;
  const filteredShops = shopsToDisplay.filter(
    (s) =>
      s.name.toLowerCase().includes(shopSearch.toLowerCase()) ||
      (s.village || '').toLowerCase().includes(shopSearch.toLowerCase()) ||
      (s.stock || []).some((item) => item.toLowerCase().includes(shopSearch.toLowerCase()))
  );

  return (
    <Container fluid="xl" className="py-4 px-3 px-md-4">
      <SectionHeader
        title="Experts, Community & Agro-Shops"
        subtitle="Agora RTC consultations, farmer discussions, and Google Maps agro-input finder"
      />

      <Nav variant="pills" className="gap-2 mb-4">
        {[
          { id: 'experts', label: 'Experts (Agora RTC)', icon: <Video size={15} /> },
          { id: 'community', label: 'Community Chat', icon: <MessageSquare size={15} /> },
          { id: 'shops', label: 'Agro-Shop Finder (Maps)', icon: <MapPin size={15} /> },
        ].map((item) => (
          <Nav.Item key={item.id}>
            <Nav.Link
              active={tab === item.id}
              onClick={() => setSelectedTab(item.id)}
              className="d-inline-flex align-items-center gap-1.5 rounded-pill fw-semibold small px-3"
              style={tab === item.id ? { backgroundColor: 'var(--fm-primary)', color: '#FFFFFF' } : { backgroundColor: '#FFFFFF', color: 'var(--fm-text)', border: '1px solid var(--fm-border)' }}
            >
              {item.icon} {item.label}
            </Nav.Link>
          </Nav.Item>
        ))}
      </Nav>

      {callBanner && (
        <Alert variant="warning" dismissible onClose={() => setCallBanner('')} className="small fw-semibold">
          {callBanner}
        </Alert>
      )}

      {/* Agora Live Video Room */}
      {inCall && (
        <Card className="fm-card border-0 mb-4 overflow-hidden">
          <Card.Header className="text-white d-flex justify-content-between align-items-center" style={{ backgroundColor: 'var(--fm-primary)' }}>
            <span className="small fw-bold">Live Agora Consultation: {callExpertName}</span>
            <div className="d-flex gap-2">
              <Button size="sm" variant="light" onClick={toggleMic}>
                {micMuted ? <MicOff size={14} /> : <Mic size={14} />}
              </Button>
              <Button size="sm" variant="danger" onClick={handleEndAgoraCall}>
                <PhoneOff size={14} className="me-1" /> End Call
              </Button>
            </div>
          </Card.Header>
          <Card.Body className="p-3">
            <Row className="g-3">
              <Col md={6}>
                <div className="small fw-semibold mb-1">Your Camera</div>
                <div ref={localVideoRef} className="rounded-3 bg-dark" style={{ height: 220 }} />
              </Col>
              <Col md={6}>
                <div className="small fw-semibold mb-1">Expert Stream</div>
                <div ref={remoteVideoRef} className="rounded-3 bg-dark" style={{ height: 220 }} />
              </Col>
            </Row>
          </Card.Body>
        </Card>
      )}

      {tab === 'experts' && (
        <Row className="g-4">
          {EXPERTS_LIST.map((ex) => (
            <Col md={6} lg={4} key={ex.id}>
              <Card className="fm-card h-100 border-0">
                <Card.Body className="p-4 d-flex flex-column justify-content-between gap-3">
                  <div>
                    <Badge pill className="fm-badge-fresh mb-2">{ex.status}</Badge>
                    <h3 className="h5 fw-bold mb-1">{ex.name}</h3>
                    <div className="small text-muted mb-2">{ex.role}</div>
                    <div className="small"><strong>Focus:</strong> {ex.crops}</div>
                    <div className="small"><strong>Languages:</strong> {ex.lang}</div>
                  </div>
                  <div className="d-flex gap-2">
                    <Button
                      as="a"
                      href={`tel:${ex.phone}`}
                      size="sm"
                      className="btn-fm-primary flex-grow-1 d-inline-flex align-items-center justify-content-center gap-1"
                    >
                      <Phone size={14} /> Call
                    </Button>
                    <Button
                      size="sm"
                      className="btn-fm-secondary flex-grow-1 d-inline-flex align-items-center justify-content-center gap-1"
                      onClick={() => handleStartAgoraCall(ex)}
                    >
                      <Video size={14} /> Video Call
                    </Button>
                  </div>
                </Card.Body>
              </Card>
            </Col>
          ))}
        </Row>
      )}

      {tab === 'community' && (
        <div className="d-flex flex-column gap-3">
          <Card className="fm-card border-0">
            <Card.Body className="p-3">
              <Form onSubmit={handlePost} className="d-flex gap-2">
                <Form.Control
                  value={postText}
                  onChange={(e) => setPostText(e.target.value)}
                  placeholder={`Share a field tip or question about ${activeCrop.name}...`}
                />
                <Button type="submit" className="btn-fm-primary d-inline-flex align-items-center gap-1 text-nowrap">
                  <Send size={14} /> Post
                </Button>
              </Form>
            </Card.Body>
          </Card>

          {communityPosts.map((p) => (
            <Card key={p.id} className="fm-card border-0">
              <Card.Body className="p-3 p-md-4">
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                  <span className="small fw-bold d-inline-flex align-items-center gap-1">
                    <Users size={14} style={{ color: 'var(--fm-primary)' }} /> {p.author}
                  </span>
                  <Badge pill className="fm-badge-fresh">{p.crop} • {p.time}</Badge>
                </div>
                <p className="small mb-0">{p.text}</p>
              </Card.Body>
            </Card>
          ))}
        </div>
      )}

      {tab === 'shops' && (
        <div className="d-flex flex-column gap-4">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 p-3 rounded-3 border bg-white small">
            <div>
              <MapPin size={15} className="me-1 text-success" />
              <strong>Searching near:</strong> {activeFarm?.village || currentUser?.village || 'Location not set'}
            </div>
            <Button size="sm" variant="outline-secondary" onClick={() => navigate('/profile')} className="d-inline-flex align-items-center gap-1">
              <Edit3 size={13} /> Change Location
            </Button>
          </div>

          <div className="d-flex flex-wrap gap-2 align-items-center">
            <div className="position-relative flex-grow-1" style={{ maxWidth: 420 }}>
              <Search size={16} className="position-absolute top-50 translate-middle-y ms-3 text-muted" />
              <Form.Control
                value={shopSearch}
                onChange={(e) => setShopSearch(e.target.value)}
                placeholder="Search shop name, location, or product..."
                className="ps-5"
              />
            </div>
            <Button className="btn-fm-primary d-inline-flex align-items-center gap-1" onClick={handleSearchGoogleMaps} disabled={mapsLoading}>
              <MapPin size={15} /> {mapsLoading ? 'Searching...' : 'Search Nearby on Google Maps'}
            </Button>
          </div>

          {mapsError && <Alert variant="info" className="small mb-0">{mapsError}</Alert>}

          {/* Interactive Google Maps Container (visible when API key is configured) */}
          <div
            ref={mapContainerRef}
            className={`rounded-4 border ${isMapsConfigured() ? '' : 'd-none'}`}
            style={{ height: 280, width: '100%' }}
          />

          <Row className="g-4">
            {filteredShops.map((shop) => (
              <Col md={6} lg={4} key={shop.id}>
                <Card className="fm-card h-100 border-0">
                  <Card.Body className="p-4 d-flex flex-column justify-content-between gap-3">
                    <div>
                      <div className="d-flex justify-content-between align-items-center mb-2">
                        <Badge pill className="fm-badge-fresh">{shop.distance || shop.rating || 'Nearby'}</Badge>
                        <span className="small text-muted">{shop.open}</span>
                      </div>
                      <h3 className="h6 fw-bold mb-1">{shop.name}</h3>
                      <div className="small text-muted mb-2">{shop.village}</div>
                      {shop.stock && (
                        <div className="d-flex flex-wrap gap-1">
                          {shop.stock.map((item) => (
                            <Badge key={item} bg="light" text="dark" className="border fw-normal">{item}</Badge>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="d-flex gap-2">
                      {shop.phone && (
                        <Button as="a" href={`tel:${shop.phone}`} size="sm" className="btn-fm-primary flex-grow-1 d-inline-flex align-items-center justify-content-center gap-1">
                          <Phone size={14} /> Call
                        </Button>
                      )}
                      <Button
                        as="a"
                        href={getGoogleMapsDirectionsUrl(shop.lat && shop.lng ? `${shop.lat},${shop.lng}` : `${shop.name}, ${shop.village}`)}
                        target="_blank"
                        rel="noreferrer"
                        size="sm"
                        className="btn-fm-secondary flex-grow-1 d-inline-flex align-items-center justify-content-center gap-1"
                      >
                        <Navigation size={14} /> Directions
                      </Button>
                    </div>
                  </Card.Body>
                </Card>
              </Col>
            ))}
          </Row>
        </div>
      )}
    </Container>
  );
};

export default Experts;
