import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Container, Row, Col, Card, Form, Badge, Button, Table, Spinner } from 'react-bootstrap';
import { MapPin, Calendar, Edit3, Search, Volume2 } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useFarmMind } from '../../context/FarmMindContext';
import { SectionHeader } from '../../components/ui/FarmUI';
import { apiRequest } from '../../services/apiClient';
import { INDIA_STATES_DISTRICTS } from '../../data/farmData';
import { getCropMedia } from '../../data/cropMedia';

const AGMARKNET_TO_COMMODITY = {
  'paddy(dhan)(common)': 'Rice',
  'paddy(common)': 'Rice',
  rice: 'Rice',
  soyabean: 'Soybean',
  cotton: 'Cotton',
  onion: 'Onion',
  wheat: 'Wheat',
  maize: 'Maize',
  sugarcane: 'Sugarcane',
  tomato: 'Tomato',
  banana: 'Banana',
  groundnut: 'Groundnut',
  pomegranate: 'Pomegranate',
  grapes: 'Grapes',
  'mango(raw-ripe)': 'Mango',
  mango: 'Mango',
  'water melon': 'Watermelon',
  potato: 'Potato',
  garlic: 'Garlic',
  'ginger(green)': 'Ginger',
  'green chilli': 'Green Chilli',
  'bhindi(ladies finger)': 'Bhindi (Okra)',
  'bajra(pearl millet/cumbu)': 'Bajra (Pearl Millet)',
  'bengal gram(gram)(whole)': 'Chana (Bengal Gram)',
  'green gram(moong)(whole)': 'Moong (Green Gram)',
  'black gram(urd beans)(whole)': 'Urad (Black Gram)',
  'red gram/arhar/tur(whole)': 'Tur (Arhar)',
  'sesamum(sesame,gingelly,til)': 'Sesame (Til)',
  'cummin seed(jeera)': 'Cumin (Jeera)',
};

const ALL_STATES = Object.keys(INDIA_STATES_DISTRICTS).sort();

const MANDI_COMMODITIES = [
  'Cotton',
  'Maize',
  'Rice',
  'Onion',
  'Soybean',
  'Wheat',
  'Tomato',
  'Potato',
  'Sugarcane',
  'Pomegranate',
  'Grapes',
  'Banana',
  'Groundnut',
  'Mango',
  'Watermelon',
  'Garlic',
  'Ginger',
  'Green Chilli',
  'Bhindi (Okra)',
  'Bajra (Pearl Millet)',
  'Chana (Bengal Gram)',
  'Moong (Green Gram)',
  'Urad (Black Gram)',
  'Tur (Arhar)',
  'Sesame (Til)',
  'Cumin (Jeera)',
];

const SAMPLE_MANDI = {
  Cotton: { min: 6800, max: 7350, modal: 7100, trend: [{ d: 'W1', p: 6950 }, { d: 'W2', p: 7020 }, { d: 'W3', p: 7080 }, { d: 'W4', p: 7100 }] },
  Maize: { min: 2050, max: 2320, modal: 2190, trend: [{ d: 'W1', p: 2100 }, { d: 'W2', p: 2150 }, { d: 'W3', p: 2170 }, { d: 'W4', p: 2190 }] },
  Rice: { min: 2800, max: 3250, modal: 3040, trend: [{ d: 'W1', p: 2950 }, { d: 'W2', p: 2990 }, { d: 'W3', p: 3010 }, { d: 'W4', p: 3040 }] },
  Onion: { min: 1400, max: 2250, modal: 1850, trend: [{ d: 'W1', p: 1700 }, { d: 'W2', p: 1760 }, { d: 'W3', p: 1810 }, { d: 'W4', p: 1850 }] },
  Pomegranate: { min: 4500, max: 11000, modal: 7800, trend: [{ d: 'W1', p: 7300 }, { d: 'W2', p: 7500 }, { d: 'W3', p: 7680 }, { d: 'W4', p: 7800 }] },
  Soybean: { min: 4200, max: 4850, modal: 4520, trend: [{ d: 'W1', p: 4380 }, { d: 'W2', p: 4440 }, { d: 'W3', p: 4490 }, { d: 'W4', p: 4520 }] },
  Wheat: { min: 2275, max: 2680, modal: 2480, trend: [{ d: 'W1', p: 2390 }, { d: 'W2', p: 2420 }, { d: 'W3', p: 2450 }, { d: 'W4', p: 2480 }] },
  Tomato: { min: 900, max: 2200, modal: 1550, trend: [{ d: 'W1', p: 1400 }, { d: 'W2', p: 1460 }, { d: 'W3', p: 1510 }, { d: 'W4', p: 1550 }] },
};

const convertPrice = (quintalValue, unit) => {
  const num = Number(quintalValue || 0);
  if (!num) return 0;
  if (unit === 'kg') return Number((num / 100).toFixed(2));
  if (unit === 'tonne') return Number((num * 10).toFixed(2));
  return Math.round(num);
};

const UNIT_LABEL = {
  quintal: 'Quintal',
  kg: 'kg',
  tonne: 'Tonne',
};

const Market = () => {
  const navigate = useNavigate();
  const { activeFarm, currentUser, speak, t } = useFarmMind();
  const [crop, setCrop] = useState('Cotton');
  const [unit, setUnit] = useState('quintal');
  const [tableFilter, setTableFilter] = useState('');

  const loc = activeFarm?.location || currentUser?.location || {};
  const [selectedState, setSelectedState] = useState(loc.state || 'Maharashtra');
  const [selectedDistrict, setSelectedDistrict] = useState(loc.district || '');
  const [customMarket, setCustomMarket] = useState('');
  const defaultMarket = [customMarket || loc.taluka || selectedDistrict || loc.village || 'Local', selectedState]
    .filter(Boolean)
    .join(', ');

  const activeMarketLabel = customMarket.trim() || (defaultMarket ? `${defaultMarket} APMC` : 'Location not set');
  const [remoteMandi, setRemoteMandi] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const params = new URLSearchParams({
      crop,
      state: selectedState || 'Maharashtra',
      district: selectedDistrict || '',
      taluka: customMarket.trim() || (!selectedDistrict ? loc.taluka || '' : ''),
      unit,
      limit: '50',
    });
    const timer = setTimeout(() => {
      if (active) setLoading(true);
    }, 0);
    apiRequest(`/api/v1/mandi/prices?${params.toString()}`, { timeoutMs: 15000, signal: controller.signal })
      .then((res) => {
        if (active && res) setRemoteMandi(res);
      })
      .catch((err) => {
        if (active && err?.name !== 'AbortError') setRemoteMandi(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [crop, unit, selectedState, selectedDistrict, loc.taluka, customMarket]);

  const stateOptions = useMemo(
    () => Array.from(new Set([selectedState, ...ALL_STATES].filter(Boolean))).sort(),
    [selectedState]
  );

  const districtOptions = useMemo(() => {
    const fromAtlas = Object.keys(INDIA_STATES_DISTRICTS[selectedState] || {});
    const fromRecords = (remoteMandi?.records || [])
      .filter((r) => !selectedState || String(r.state || '').toLowerCase() === selectedState.toLowerCase())
      .map((r) => r.district);
    return Array.from(new Set([selectedDistrict, ...fromAtlas, ...fromRecords].filter(Boolean))).sort();
  }, [selectedState, selectedDistrict, remoteMandi]);

  const marketOptions = useMemo(() => {
    const liveDistrictMarkets = remoteMandi?.districtMarkets || [];
    const matchingRecordMarkets = (remoteMandi?.records || [])
      .filter(
        (r) =>
          !selectedDistrict ||
          String(r.district || '').toLowerCase().includes(selectedDistrict.toLowerCase())
      )
      .map((r) => r.market);
    const atlasTalukas = selectedDistrict
      ? INDIA_STATES_DISTRICTS[selectedState]?.[selectedDistrict] || []
      : [];
    const existingLower = [...liveDistrictMarkets, ...matchingRecordMarkets].map((m) => String(m).toLowerCase());
    const extraTalukas = atlasTalukas.filter(
      (tal) => !existingLower.some((m) => m.includes(String(tal).toLowerCase()))
    );
    return Array.from(
      new Set([customMarket, ...liveDistrictMarkets, ...matchingRecordMarkets, ...extraTalukas].filter(Boolean))
    );
  }, [selectedState, selectedDistrict, customMarket, remoteMandi]);

  const fallback = useMemo(
    () =>
      SAMPLE_MANDI[crop] || {
        min: 2200,
        max: 4500,
        modal: 3400,
        trend: [
          { d: 'W1', p: 3200 },
          { d: 'W2', p: 3280 },
          { d: 'W3', p: 3350 },
          { d: 'W4', p: 3400 },
        ],
      },
    [crop]
  );
  const data = remoteMandi || fallback;
  const records = useMemo(
    () =>
      Array.isArray(remoteMandi?.records)
        ? remoteMandi.records
        : [
            {
              state: selectedState || loc.state || 'Maharashtra',
              district: selectedDistrict || loc.district || 'Local',
              market: activeMarketLabel,
              commodity: crop,
              variety: 'Cached Reference',
              grade: 'FAQ',
              arrival_date: 'Offline Reference',
              min_price: fallback.min,
              max_price: fallback.max,
              modal_price: fallback.modal,
            },
          ],
    [remoteMandi, selectedState, selectedDistrict, loc.state, loc.district, activeMarketLabel, crop, fallback]
  );

  const selectedMarketKey = customMarket.trim().toLowerCase();
  const marketMatchedRows = useMemo(
    () =>
      selectedMarketKey
        ? records.filter((r) => String(r.market || '').toLowerCase().includes(selectedMarketKey))
        : [],
    [records, selectedMarketKey]
  );

  const filteredRecords = useMemo(() => {
    const baseList = marketMatchedRows.length > 0 ? marketMatchedRows : records;
    const q = tableFilter.trim().toLowerCase();
    if (!q) return baseList;
    return baseList.filter(
      (r) =>
        String(r.market || '').toLowerCase().includes(q) ||
        String(r.district || '').toLowerCase().includes(q) ||
        String(r.state || '').toLowerCase().includes(q) ||
        String(r.variety || '').toLowerCase().includes(q)
    );
  }, [records, marketMatchedRows, tableFilter]);

  const districtCommodityChips = useMemo(() => {
    const activeRows = remoteMandi?.districtActiveRecords || [];
    if (!activeRows.length) return [];
    const byFriendly = new Map();
    for (const row of activeRows) {
      const rawComm = String(row.commodity || '').trim();
      const friendly = AGMARKNET_TO_COMMODITY[rawComm.toLowerCase()] || rawComm;
      if (!byFriendly.has(friendly)) {
        byFriendly.set(friendly, {
          friendly,
          selectable: MANDI_COMMODITIES.includes(friendly),
          modal_price: row.modal_price,
          market: row.market,
        });
      }
    }
    return Array.from(byFriendly.values()).slice(0, 8);
  }, [remoteMandi]);

  const displayMin = convertPrice(data.min, unit);
  const displayMax = convertPrice(data.max, unit);
  const displayModal = convertPrice(data.modal, unit);
  const chartData = (data.trend || []).map((pt) => ({
    ...pt,
    shortLabel: String(pt.d || '').replace(/^APMC\s+/i, '').slice(0, 10),
    p: convertPrice(pt.p, unit),
  }));

  const localKeyword = (customMarket.trim() || selectedDistrict.trim() || loc.taluka || loc.district || '').toLowerCase();
  const displayArrivalDate = remoteMandi?.isLive
    ? remoteMandi.arrivalDate || records?.[0]?.arrival_date || 'Reported Today'
    : 'Offline Reference';
  const requestedLocationMissing =
    Boolean(remoteMandi?.isLive) &&
    ((Boolean(selectedDistrict) && remoteMandi.districtMatched === false) ||
      (Boolean(selectedMarketKey) && marketMatchedRows.length === 0));

  return (
    <Container fluid="xl" className="py-3 py-md-4 px-3 px-md-4">
      <SectionHeader
        title="Mandi Prices"
        subtitle={`Showing ${crop} rates for ${remoteMandi?.market || activeMarketLabel}`}
        action={
          <div className="d-flex flex-wrap gap-2">
            <Form.Select size="sm" value={unit} onChange={(e) => setUnit(e.target.value)} style={{ width: 118 }}>
              <option value="quintal">₹ / Quintal</option>
              <option value="kg">₹ / kg</option>
              <option value="tonne">₹ / Tonne</option>
            </Form.Select>
            <Button
              size="sm"
              variant="outline-success"
              onClick={() =>
                speak(
                  `${crop} modal price in ${remoteMandi?.market || activeMarketLabel} is ${displayModal} rupees per ${UNIT_LABEL[unit]}. Range is ${displayMin} to ${displayMax} rupees.`
                )
              }
              className="d-inline-flex align-items-center gap-1"
            >
              <Volume2 size={13} /> {t('readAloud')}
            </Button>
            <Button size="sm" variant="outline-secondary" onClick={() => navigate('/profile')} className="d-inline-flex align-items-center gap-1">
              <Edit3 size={13} /> Location
            </Button>
          </div>
        }
      />

      {/* State / District / Market / Commodity Selector Card */}
      <Card className="fm-card border-0 mb-4">
        <Card.Body className="p-3 p-md-4">
          <Row className="g-2 g-md-3">
            <Col xs={6} md={3}>
              <Form.Label className="small fw-semibold mb-1" style={{ color: 'var(--fm-text-muted)' }}>State</Form.Label>
              <Form.Select
                size="sm"
                value={selectedState}
                onChange={(e) => {
                  setSelectedState(e.target.value);
                  setSelectedDistrict('');
                  setCustomMarket('');
                }}
              >
                {stateOptions.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </Form.Select>
            </Col>
            <Col xs={6} md={3}>
              <Form.Label className="small fw-semibold mb-1" style={{ color: 'var(--fm-text-muted)' }}>District</Form.Label>
              <Form.Select
                size="sm"
                value={selectedDistrict}
                onChange={(e) => {
                  setSelectedDistrict(e.target.value);
                  setCustomMarket('');
                }}
              >
                <option value="">All Districts ({selectedState})</option>
                {districtOptions.map((dist) => (
                  <option key={dist} value={dist}>{dist}</option>
                ))}
              </Form.Select>
            </Col>
            <Col xs={6} md={3}>
              <Form.Label className="small fw-semibold mb-1" style={{ color: 'var(--fm-text-muted)' }}>Market / APMC</Form.Label>
              <Form.Select
                size="sm"
                value={customMarket}
                onChange={(e) => setCustomMarket(e.target.value)}
              >
                <option value="">All APMCs {selectedDistrict ? `(${selectedDistrict})` : ''}</option>
                {marketOptions.map((mkt) => (
                  <option key={mkt} value={mkt}>{mkt}</option>
                ))}
              </Form.Select>
            </Col>
            <Col xs={6} md={3}>
              <Form.Label className="small fw-semibold mb-1" style={{ color: 'var(--fm-text-muted)' }}>Commodity</Form.Label>
              <Form.Select size="sm" value={crop} onChange={(e) => setCrop(e.target.value)}>
                {MANDI_COMMODITIES.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </Form.Select>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Highlighted Crop Current Prices Card (Min / Lime Modal / Max) */}
      <Card className="fm-card border-0 mb-4">
        <Card.Body className="p-4">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
            <div className="d-flex align-items-center gap-3">
              <img
                src={getCropMedia(crop).image}
                alt={crop}
                className="rounded-circle object-fit-cover"
                style={{ width: 48, height: 48 }}
              />
              <div>
                <h2 className="h5 fw-bold mb-0">{crop} — Current Prices</h2>
                <div className="small" style={{ color: 'var(--fm-text-muted)' }}>
                  ₹ / {UNIT_LABEL[unit]} • {requestedLocationMissing ? `Nearest Active: ${remoteMandi?.market || activeMarketLabel}` : (remoteMandi?.market || activeMarketLabel)}
                </div>
              </div>
            </div>
            <div className="d-flex align-items-center gap-2">
              {loading && <Spinner animation="border" size="sm" variant="success" />}
              <Badge pill className={remoteMandi?.isLive ? 'fm-badge-lime px-3 py-2' : 'fm-badge-gold px-3 py-2'}>
                {remoteMandi?.isLive ? `Agmarknet Live (${records.length} yards)` : 'Offline / Cached Reference'}
              </Badge>
            </div>
          </div>

          <Row className="g-2 g-md-3 text-center">
            <Col xs={4}>
              <div className="px-2 py-3 rounded-4 h-100" style={{ backgroundColor: 'var(--fm-bg)' }}>
                <div className="fm-display fw-bold mb-1 text-nowrap" style={{ fontSize: 'clamp(1rem, 4vw, 1.45rem)' }}>₹{displayMin}</div>
                <div style={{ fontSize: 12, color: 'var(--fm-text-muted)' }}>Min Price</div>
              </div>
            </Col>
            <Col xs={4}>
              <div className="px-2 py-3 rounded-4 h-100" style={{ backgroundColor: 'var(--fm-lime)', color: 'var(--fm-dark)' }}>
                <div className="fm-display fw-bold mb-1 text-nowrap" style={{ fontSize: 'clamp(1rem, 4vw, 1.45rem)' }}>₹{displayModal}</div>
                <div style={{ fontSize: 12 }} className="fw-bold">Modal Price</div>
              </div>
            </Col>
            <Col xs={4}>
              <div className="px-2 py-3 rounded-4 h-100" style={{ backgroundColor: 'var(--fm-bg)' }}>
                <div className="fm-display fw-bold mb-1 text-nowrap" style={{ fontSize: 'clamp(1rem, 4vw, 1.45rem)' }}>₹{displayMax}</div>
                <div style={{ fontSize: 12, color: 'var(--fm-text-muted)' }}>Max Price</div>
              </div>
            </Col>
          </Row>

          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-3 pt-3 border-top small" style={{ color: 'var(--fm-text-muted)' }}>
            <span>
              <MapPin size={13} className="me-1" />
              {requestedLocationMissing ? 'Nearest Active Yard: ' : 'Market: '}
              <strong>{remoteMandi?.market || activeMarketLabel}</strong>
            </span>
            <span><Calendar size={13} className="me-1" />Arrival Date: <strong>{displayArrivalDate}</strong></span>
          </div>
          {requestedLocationMissing && (
            <div className="mt-2 small px-3 py-2 rounded-3" style={{ backgroundColor: 'var(--fm-warning-bg)', color: 'var(--fm-warning-text)' }}>
              <div>
                No live <strong>{crop}</strong> arrivals reported today in{' '}
                <strong>{[customMarket, selectedDistrict].filter(Boolean).join(', ')}</strong>; showing nearest active{' '}
                <strong>{selectedState}</strong> APMC yards.
              </div>
              {districtCommodityChips.length > 0 && (
                <div className="mt-2 pt-2 border-top d-flex flex-wrap align-items-center gap-1" style={{ borderColor: 'rgba(133, 100, 4, 0.2)' }}>
                  <span className="fw-semibold me-1">Live today in {selectedDistrict}:</span>
                  {districtCommodityChips.map((ch) => (
                    <Button
                      key={ch.friendly}
                      size="sm"
                      variant={ch.selectable ? 'light' : 'outline-secondary'}
                      disabled={!ch.selectable}
                      onClick={() => {
                        if (ch.selectable) {
                          setCrop(ch.friendly);
                          setCustomMarket('');
                        }
                      }}
                      className="py-0 px-2 rounded-pill"
                      style={{ fontSize: 11, minHeight: 24 }}
                    >
                      {ch.friendly} ₹{convertPrice(ch.modal_price, unit)}
                    </Button>
                  ))}
                </div>
              )}
            </div>
          )}
        </Card.Body>
      </Card>

      {chartData.length > 0 && (
        <Card className="fm-card border-0 mb-4">
          <Card.Body className="p-3 p-md-4">
            <h2 className="h6 fw-bold mb-3">
              {crop} {remoteMandi?.isLive ? 'Across Top APMC Mandis' : 'Reference Trend'} (₹ / {UNIT_LABEL[unit]})
            </h2>
            <div style={{ height: 250 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 14, left: 0, bottom: 20 }}>
                  <XAxis dataKey="shortLabel" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={46} />
                  <YAxis tick={{ fontSize: 11 }} domain={['auto', 'auto']} width={48} />
                  <Tooltip />
                  <Line type="monotone" dataKey="p" name={`Modal Price (₹/${UNIT_LABEL[unit]})`} stroke="#244C35" strokeWidth={3} dot={{ fill: '#75E957', r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card.Body>
        </Card>
      )}

      <Card className="fm-card border-0">
        <Card.Body className="p-3 p-md-4">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <div>
              <h2 className="h6 fw-bold mb-0">APMC Mandi Comparison ({filteredRecords.length})</h2>
              <div className="small text-muted">Sorted to prioritize {selectedDistrict || loc.taluka || loc.district || 'your region'} first</div>
            </div>
            <div className="d-flex align-items-center gap-2 w-100 w-sm-auto" style={{ maxWidth: 260 }}>
              <Search size={15} className="text-muted flex-shrink-0" />
              <Form.Control
                size="sm"
                value={tableFilter}
                onChange={(e) => setTableFilter(e.target.value)}
                placeholder="Filter APMC or district..."
              />
            </div>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="d-md-none d-flex flex-column gap-2">
            {filteredRecords.length === 0 ? (
              <div className="text-center p-3 rounded-4 small" style={{ backgroundColor: 'var(--fm-bg)', color: 'var(--fm-text-muted)' }}>
                No rows in this list matched &ldquo;{tableFilter}&rdquo;.
                {tableFilter.trim().length >= 3 && (
                  <div className="mt-2">
                    <Button
                      size="sm"
                      className="btn-fm-lime py-1 px-3"
                      style={{ minHeight: 34 }}
                      onClick={() => {
                        setSelectedDistrict(tableFilter.trim());
                        setTableFilter('');
                      }}
                    >
                      Search &ldquo;{tableFilter.trim()}&rdquo; on Live AGMARKNET →
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              filteredRecords.map((row, idx) => (
                <div key={`mob-${row.market}-${idx}`} className="p-3 rounded-4 border bg-white">
                  <div className="d-flex justify-content-between align-items-start gap-2 mb-1">
                    <div>
                      <div className="fw-bold small">{row.market}</div>
                      <div style={{ fontSize: 12, color: 'var(--fm-text-muted)' }}>
                        {row.district}, {row.state} • {row.arrival_date || '—'}
                      </div>
                    </div>
                    <Badge pill className="fm-badge-lime">₹{convertPrice(row.modal_price, unit)}</Badge>
                  </div>
                  <div className="d-flex justify-content-between small mt-2 pt-2 border-top" style={{ color: 'var(--fm-text-muted)', fontSize: 12 }}>
                    <span>Min: <strong>₹{convertPrice(row.min_price, unit)}</strong></span>
                    <span>Modal: <strong>₹{convertPrice(row.modal_price, unit)}</strong></span>
                    <span>Max: <strong>₹{convertPrice(row.max_price, unit)}</strong></span>
                  </div>
                </div>
              ))
            )}
          </div>

          <Table responsive hover className="d-none d-md-table align-middle small mb-0">
            <thead className="table-light">
              <tr>
                <th>APMC Market</th>
                <th>District</th>
                <th>State</th>
                <th>Arrival Date</th>
                <th className="text-end">Min (₹/{UNIT_LABEL[unit]})</th>
                <th className="text-end">Modal (₹/{UNIT_LABEL[unit]})</th>
                <th className="text-end">Max (₹/{UNIT_LABEL[unit]})</th>
              </tr>
            </thead>
            <tbody>
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center text-muted py-4">
                    No mandi rows match the current filter.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((row, idx) => {
                  const isNear = Boolean(
                    localKeyword &&
                      (row.market.toLowerCase().includes(localKeyword) ||
                        row.district.toLowerCase().includes(localKeyword))
                  );
                  return (
                    <tr key={`${row.market}-${row.variety}-${idx}`}>
                      <td className="fw-semibold">
                        {row.market}
                        {isNear && <Badge pill className="fm-badge-fresh ms-2">Local Match</Badge>}
                      </td>
                      <td>{row.district}</td>
                      <td>{row.state}</td>
                      <td>{row.arrival_date || '—'}</td>
                      <td className="text-end">₹{convertPrice(row.min_price, unit)}</td>
                      <td className="text-end fw-bold" style={{ color: 'var(--fm-primary)' }}>
                        ₹{convertPrice(row.modal_price, unit)}
                      </td>
                      <td className="text-end">₹{convertPrice(row.max_price, unit)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </Table>
        </Card.Body>
      </Card>
    </Container>
  );
};

export default Market;
