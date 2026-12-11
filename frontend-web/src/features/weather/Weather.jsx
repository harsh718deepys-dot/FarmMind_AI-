import React, { useEffect, useState } from 'react';
import { Container, Row, Col, Card, Alert, Badge, Button, Form, Spinner } from 'react-bootstrap';
import { CloudRain, Wind, Droplets, Sun, RefreshCw, MapPin, Volume2, Navigation } from 'lucide-react';
import { useFarmMind } from '../../context/FarmMindContext';
import { fetchOpenMeteoWeather, computeCropWeatherAdvisory } from '../../services/weatherService';
import { SectionHeader } from '../../components/ui/FarmUI';

const Weather = () => {
  const { activeCrop, activeFarm, currentUser, profile, speak, t } = useFarmMind();
  const locObj = activeFarm?.location || currentUser?.location;
  const defaultPlace = locObj?.taluka || locObj?.district || locObj?.village || profile.village || '';
  const [query, setQuery] = useState(defaultPlace);
  const [weather, setWeather] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadWeather = async (params) => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchOpenMeteoWeather(params);
      setWeather(data);
    } catch (err) {
      setError(err.message || 'Unable to load weather data offline.');
      setWeather(null);
    } finally {
      setLoading(false);
    }
  };

  const fullLocString = [locObj?.village || profile.village, locObj?.taluka, locObj?.district, locObj?.state]
    .filter(Boolean)
    .join(', ');
  const locLat = locObj?.latitude ?? null;
  const locLon = locObj?.longitude ?? null;

  useEffect(() => {
    if (locLat != null && locLon != null) {
      loadWeather({ latitude: locLat, longitude: locLon, locationName: defaultPlace || fullLocString });
    } else if (fullLocString || defaultPlace) {
      loadWeather({ locationName: fullLocString || defaultPlace });
    } else {
      setLoading(false);
    }
  }, [defaultPlace, fullLocString, locLat, locLon]);

  const handleUseGPS = () => {
    if (!navigator.geolocation) {
      setError('GPS geolocation is not supported on this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => loadWeather({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      () => setError('Location permission denied. Search by village or city name instead.')
    );
  };

  const advisories = weather
    ? computeCropWeatherAdvisory(activeCrop.name, weather.current, weather.daily?.[0])
    : [];

  return (
    <Container fluid="xl" className="py-4 px-3 px-md-4">
      <SectionHeader
        title="Weather, Rainfall & Smart Irrigation"
        subtitle={weather ? `${weather.location} • ${weather.source}` : 'Live Open-Meteo Forecast'}
        action={
          <div className="d-flex flex-wrap gap-2">
            <Button size="sm" variant="outline-secondary" onClick={handleUseGPS} className="d-inline-flex align-items-center gap-1">
              <Navigation size={14} /> Use GPS
            </Button>
            <Button size="sm" variant="outline-success" onClick={() => loadWeather({ locationName: query })} className="d-inline-flex align-items-center gap-1">
              <RefreshCw size={14} /> Refresh
            </Button>
            {weather && (
              <Button
                size="sm"
                className="btn-fm-primary d-inline-flex align-items-center gap-1"
                onClick={() =>
                  speak(
                    `Weather in ${weather.location}: ${weather.current.temp} degrees Celsius, humidity ${weather.current.humidity} percent, wind ${weather.current.wind} kilometers per hour. Today's rain probability is ${weather.daily?.[0]?.rainProb || 0} percent.`
                  )
                }
              >
                <Volume2 size={14} /> {t('readAloud')}
              </Button>
            )}
          </div>
        }
      />

      {/* Search Location */}
      <Card className="fm-card border-0 mb-4">
        <Card.Body className="p-3">
          <Form
            onSubmit={(e) => {
              e.preventDefault();
              loadWeather({ locationName: query });
            }}
            className="d-flex gap-2"
          >
            <div className="position-relative flex-grow-1">
              <MapPin size={16} className="position-absolute top-50 translate-middle-y ms-3 text-muted" />
              <Form.Control
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Enter village, taluka, or district (e.g., Baramati, Nashik, Nagpur)..."
                className="ps-5"
              />
            </div>
            <Button type="submit" className="btn-fm-primary">Get Forecast</Button>
          </Form>
        </Card.Body>
      </Card>

      {loading && (
        <div className="text-center py-5">
          <Spinner animation="border" variant="success" />
          <div className="small text-muted mt-2">Fetching live weather from Open-Meteo...</div>
        </div>
      )}

      {error && !loading && (
        <Alert variant="warning" className="small">
          <strong>Weather Unavailable:</strong> {error}
        </Alert>
      )}

      {weather && !loading && (
        <>
          {weather.isCached && (
            <Alert variant="info" className="small mb-4">
              Showing offline cached Open-Meteo data from <strong>{weather.fetchedAt}</strong>. Connect to internet and click Refresh for live updates.
            </Alert>
          )}

          {/* Atmospheric Weather Hero Card */}
          <div className="fm-weather-hero p-4 p-md-5 mb-4">
            <div className="d-flex flex-wrap justify-content-between align-items-start gap-3">
              <div>
                <div className="d-inline-flex align-items-center gap-1 small fw-semibold text-white text-opacity-90 mb-1">
                  <MapPin size={14} /> {weather.location}
                </div>
                <div className="fm-display fw-extrabold" style={{ fontSize: 'clamp(2.75rem, 6vw, 4rem)', lineHeight: 1 }}>
                  {weather.current.temp}°C
                </div>
                <div className="small text-white text-opacity-90 mt-1">
                  {(weather.daily?.[0]?.rainProb ?? 0) > 45 ? 'Rainy / Overcast' : (weather.current.humidity > 70 ? 'Partly Cloudy' : 'Clear Sky')} • {weather.fetchedAt}
                </div>
              </div>
              <div className="d-flex flex-column align-items-end gap-2">
                {weather.daily?.[0]?.rainProb > 40 ? <CloudRain size={48} className="text-white" /> : <Sun size={48} style={{ color: '#FFE066' }} />}
                <span className="badge bg-white bg-opacity-25 text-white rounded-pill px-3 py-2 small">
                  {weather.source}
                </span>
              </div>
            </div>
          </div>

          {/* 3 Clean Metric Cards: Humidity, Rain Chance, Wind */}
          <Row className="g-3 mb-4">
            <Col xs={4}>
              <Card className="fm-card border-0 text-center p-3 h-100">
                <Droplets size={20} className="mx-auto mb-1 text-primary" />
                <div style={{ fontSize: 12, color: 'var(--fm-text-muted)' }}>Humidity</div>
                <div className="fm-display h4 fw-bold mb-0">{weather.current.humidity}%</div>
              </Card>
            </Col>
            <Col xs={4}>
              <Card className="fm-card border-0 text-center p-3 h-100">
                <CloudRain size={20} className="mx-auto mb-1 text-primary" />
                <div style={{ fontSize: 12, color: 'var(--fm-text-muted)' }}>Rain Chance</div>
                <div className="fm-display h4 fw-bold mb-0">{weather.daily?.[0]?.rainProb ?? 0}%</div>
              </Card>
            </Col>
            <Col xs={4}>
              <Card className="fm-card border-0 text-center p-3 h-100">
                <Wind size={20} className="mx-auto mb-1" style={{ color: 'var(--fm-secondary)' }} />
                <div style={{ fontSize: 12, color: 'var(--fm-text-muted)' }}>Wind</div>
                <div className="fm-display h4 fw-bold mb-0">{weather.current.wind} km/h</div>
              </Card>
            </Col>
          </Row>

          {/* Dynamic Crop & Irrigation Advisories */}
          <Row className="g-3 mb-4">
            {advisories.map((adv) => (
              <Col md={6} key={adv.title}>
                <div
                  className="p-3 p-md-4 rounded-4 h-100"
                  style={{
                    backgroundColor: adv.level === 'warning' ? 'var(--fm-warning-bg)' : 'var(--fm-pale)',
                    color: adv.level === 'warning' ? 'var(--fm-warning-text)' : 'var(--fm-primary)',
                  }}
                >
                  <div className="fw-bold mb-1 d-flex align-items-center gap-2">
                    <Sun size={17} /> {adv.title}
                  </div>
                  <p className="small mb-0">{adv.detail}</p>
                </div>
              </Col>
            ))}
          </Row>

          {/* 5-Day Forecast */}
          <Card className="fm-card border-0">
            <Card.Body className="p-4">
              <h2 className="h6 fw-bold mb-3">5-Day Forecast &amp; Spray Feasibility ({weather.location})</h2>
              <Row className="g-3">
                {weather.daily.map((d) => (
                  <Col xs={6} sm={4} md key={d.date}>
                    <div className="p-3 rounded-3 border text-center h-100" style={{ backgroundColor: 'var(--fm-bg)' }}>
                      <div className="small fw-bold text-muted mb-2">{d.label}</div>
                      {d.rainProb > 40 ? <CloudRain size={22} className="text-primary mb-2" /> : <Sun size={22} className="text-warning mb-2" />}
                      <div className="h6 fw-bold mb-1">{d.tempMax}° / {d.tempMin}°C</div>
                      <div style={{ fontSize: 12 }}>Rain: {d.rainProb}% ({d.rainMm} mm)</div>
                      <div style={{ fontSize: 12 }} className="mb-2"><Wind size={11} className="me-1" />{d.windMax} km/h</div>
                      <Badge pill className={d.spray === 'Ideal' ? 'fm-badge-fresh' : d.spray === 'Caution' ? 'fm-badge-gold' : 'fm-badge-danger'}>
                        Spray: {d.spray}
                      </Badge>
                    </div>
                  </Col>
                ))}
              </Row>
            </Card.Body>
          </Card>
        </>
      )}
    </Container>
  );
};

export default Weather;
