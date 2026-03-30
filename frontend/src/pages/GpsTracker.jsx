import { useEffect, useState, useRef } from 'react';
import { driverPushGPS } from '../services/api';

// Ghana / Accra default starting point for simulation
const GHANA_CENTER = { lat: 5.6037, lng: -0.1870 };

export default function GpsTracker() {
  const [tracking,  setTracking]  = useState(false);
  const [simMode,   setSimMode]   = useState(false);
  const [lastPos,   setLastPos]   = useState(null);
  const [log,       setLog]       = useState([]);
  const [error,     setError]     = useState('');
  const [pushError, setPushError] = useState('');

  // Sim controls
  const [simLat, setSimLat] = useState(String(GHANA_CENTER.lat));
  const [simLng, setSimLng] = useState(String(GHANA_CENTER.lng));

  const watchRef = useRef(null);
  const simRef   = useRef(null);
  // Keep latest position in a ref so interval closure always has it
  const posRef   = useRef({ lat: GHANA_CENTER.lat, lng: GHANA_CENTER.lng });

  const geoAvailable = typeof navigator !== 'undefined' && !!navigator.geolocation;

  // ── Push one fix to the server ───────────────────────────────────────
  const pushFix = async (latitude, longitude, speed_kmh = null) => {
    const entry = {
      latitude:  Number(latitude),
      longitude: Number(longitude),
      speed_kmh,
      timestamp: new Date().toISOString(),
    };
    setLastPos(entry);
    setLog(prev => [entry, ...prev.slice(0, 49)]);
    setPushError('');
    try {
      await driverPushGPS({ latitude, longitude, speed_kmh });
    } catch (err) {
      setPushError('Server push failed: ' + err.message);
    }
  };

  // ── Real geolocation tracking ────────────────────────────────────────
  const startRealTracking = () => {
    setError('');
    setTracking(true);
    setSimMode(false);
    setLog([]);
    watchRef.current = navigator.geolocation.watchPosition(
      pos => {
        const { latitude, longitude, speed } = pos.coords;
        const speed_kmh = speed != null ? Math.round(speed * 3.6) : null;
        posRef.current = { lat: latitude, lng: longitude };
        pushFix(latitude, longitude, speed_kmh);
      },
      err => {
        setError(`GPS error: ${err.message}. Switching to simulation mode.`);
        stopTracking();
        startSimTracking(posRef.current.lat, posRef.current.lng);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
  };

  // ── Simulated tracking ────────────────────────────────────────────────
  const startSimTracking = (startLat, startLng) => {
    const lat0 = startLat || parseFloat(simLat) || GHANA_CENTER.lat;
    const lng0 = startLng || parseFloat(simLng) || GHANA_CENTER.lng;
    setError('');
    setTracking(true);
    setSimMode(true);
    setLog([]);
    posRef.current = { lat: lat0, lng: lng0 };

    // Push initial position immediately
    pushFix(lat0, lng0, 0);

    simRef.current = setInterval(() => {
      posRef.current.lat += (Math.random() - 0.5) * 0.0015;
      posRef.current.lng += (Math.random() - 0.5) * 0.0015;
      const speed_kmh = Math.round(15 + Math.random() * 50);
      setSimLat(posRef.current.lat.toFixed(6));
      setSimLng(posRef.current.lng.toFixed(6));
      pushFix(posRef.current.lat, posRef.current.lng, speed_kmh);
    }, 3000);
  };

  const stopTracking = () => {
    setTracking(false);
    setSimMode(false);
    if (watchRef.current != null) {
      navigator.geolocation.clearWatch(watchRef.current);
      watchRef.current = null;
    }
    if (simRef.current) {
      clearInterval(simRef.current);
      simRef.current = null;
    }
  };

  // Cleanup on unmount
  useEffect(() => () => stopTracking(), []);

  const handleStart = () => {
    if (geoAvailable) startRealTracking();
    else startSimTracking();
  };

  return (
    <div>
      {/* ── Header ─────────────────────────────────────────────── */}
      <div className="page-header">
        <div className="page-header-left">
          <h1>GPS Tracker</h1>
          <p>Broadcast your live location to the dispatch centre</p>
        </div>

        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
          {tracking ? (
            <>
              <span style={{
                width:10, height:10, borderRadius:'50%', background:'#10b981',
                display:'inline-block', animation:'gps-pulse 1.4s infinite',
              }} />
              <span style={{ color:'#10b981', fontWeight:700, fontSize:13 }}>
                {simMode ? 'SIMULATING' : 'LIVE'}
              </span>
              <button
                onClick={stopTracking}
                style={{ background:'#ef4444', color:'#fff', border:'none',
                         borderRadius:6, padding:'6px 16px', cursor:'pointer', fontWeight:600, marginLeft:6 }}
              >
                Stop
              </button>
            </>
          ) : (
            <button
              onClick={handleStart}
              style={{ background:'#3b82f6', color:'#fff', border:'none',
                       borderRadius:6, padding:'8px 20px', cursor:'pointer',
                       fontWeight:600, fontSize:14 }}
            >
              {geoAvailable ? '▶ Start Transmitting' : '▶ Start Demo Simulation'}
            </button>
          )}
        </div>
      </div>

      {/* ── Notices ────────────────────────────────────────────── */}
      {error     && <div className="alert alert-error mb-4">{error}</div>}
      {pushError && <div style={{ background:'#fef2f2', border:'1px solid #fecaca', borderRadius:8, padding:'8px 14px', fontSize:12, color:'#dc2626', marginBottom:12 }}>{pushError}</div>}

      {!geoAvailable && !tracking && (
        <div style={{ background:'#fefce8', border:'1px solid #fde68a', borderRadius:8,
                      padding:'10px 16px', fontSize:12, color:'#92400e', marginBottom:16 }}>
          ⚠️ Real GPS is not available in this environment.
          Clicking <strong>Start Demo Simulation</strong> will move the vehicle automatically
          so you can still demonstrate live tracking to your lecturer.
        </div>
      )}

      {geoAvailable && !tracking && (
        <div style={{ background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:8,
                      padding:'10px 16px', fontSize:12, color:'#1e40af', marginBottom:16 }}>
          ℹ️ Your browser will ask for location permission when you press Start. If you are on a desktop
          without GPS hardware, the browser may fall back to Wi-Fi / IP-based location or deny the request —
          the tracker will automatically switch to simulation mode if that happens.
        </div>
      )}

      <div className="grid-2">
        {/* ── Control panel ─────────────────────────────────── */}
        <div className="card">
          <div className="card-header"><h3>Tracker Controls</h3></div>
          <div className="card-body">

            {/* Sim starting position (only shown when not real-geo and not yet tracking) */}
            {!geoAvailable && !tracking && (
              <div style={{ marginBottom:16 }}>
                <div style={{ fontSize:12, fontWeight:600, color:'#64748b', marginBottom:8 }}>
                  Starting coordinates for simulation:
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label" style={{ fontSize:11 }}>Latitude</label>
                    <input className="form-control" style={{ fontSize:12 }}
                      value={simLat} onChange={e => setSimLat(e.target.value)} placeholder="5.6037" />
                  </div>
                  <div className="form-group">
                    <label className="form-label" style={{ fontSize:11 }}>Longitude</label>
                    <input className="form-control" style={{ fontSize:12 }}
                      value={simLng} onChange={e => setSimLng(e.target.value)} placeholder="-0.1870" />
                  </div>
                </div>
                <div style={{ fontSize:11, color:'#94a3b8', marginTop:4 }}>
                  Default: Accra, Ghana. Change to your incident location if needed.
                </div>
              </div>
            )}

            {/* Live position display */}
            {lastPos ? (
              <div style={{ padding:16, background: simMode ? '#fefce8' : '#f0fdf4',
                            borderRadius:8, border:`1px solid ${simMode ? '#fde68a' : '#bbf7d0'}` }}>
                <div style={{ fontSize:11, fontWeight:700, color: simMode ? '#92400e' : '#16a34a', marginBottom:10, letterSpacing:'0.05em' }}>
                  {simMode ? '🔄 SIMULATED POSITION' : '📍 LIVE POSITION'}
                </div>
                <div style={{ fontFamily:'monospace', fontSize:18, fontWeight:700, color: simMode ? '#78350f' : '#15803d' }}>
                  {Number(lastPos.latitude).toFixed(6)}
                </div>
                <div style={{ fontFamily:'monospace', fontSize:18, fontWeight:700, color: simMode ? '#78350f' : '#15803d' }}>
                  {Number(lastPos.longitude).toFixed(6)}
                </div>
                {lastPos.speed_kmh != null && (
                  <div style={{ fontSize:13, color: simMode ? '#92400e' : '#16a34a', marginTop:8, fontWeight:500 }}>
                    🚀 {lastPos.speed_kmh} km/h
                  </div>
                )}
                <div style={{ fontSize:11, color:'#94a3b8', marginTop:6 }}>
                  Last update: {new Date(lastPos.timestamp).toLocaleTimeString()}
                </div>
              </div>
            ) : (
              <div style={{ padding:16, background:'#f8fafc', borderRadius:8, border:'1px solid #e2e8f0',
                            fontSize:13, color:'#64748b', textAlign:'center' }}>
                {tracking
                  ? 'Acquiring position…'
                  : `Press ▶ ${geoAvailable ? 'Start Transmitting' : 'Start Demo Simulation'} to begin.`}
              </div>
            )}

            {/* Status indicator */}
            <div style={{ marginTop:16, display:'flex', alignItems:'center', gap:8 }}>
              <span style={{ width:8, height:8, borderRadius:'50%',
                             background: tracking ? '#10b981' : '#94a3b8', display:'inline-block' }} />
              <span style={{ fontSize:12, color: tracking ? '#10b981' : '#94a3b8', fontWeight:600 }}>
                {tracking
                  ? (simMode ? 'Simulating — dispatch can see this vehicle moving' : 'Broadcasting — dispatch can see your live location')
                  : 'Offline — not transmitting'}
              </span>
            </div>
          </div>
        </div>

        {/* ── Location log ──────────────────────────────────── */}
        <div className="card" style={{ display:'flex', flexDirection:'column' }}>
          <div className="card-header">
            <h3>Location Log</h3>
            {tracking && (
              <span style={{ fontSize:11, color:'#10b981', fontWeight:600 }}>
                ● {simMode ? 'SIMULATING' : 'BROADCASTING'} · {log.length} fixes sent
              </span>
            )}
          </div>
          <div style={{ flex:1, overflowY:'auto', maxHeight:400, padding:'0 16px' }}>
            {log.length === 0 ? (
              <div style={{ padding:'20px 0', color:'#94a3b8', fontSize:13, textAlign:'center' }}>
                Updates will appear here once you start.
              </div>
            ) : log.map((entry, i) => (
              <div key={i} style={{ padding:'8px 0', borderBottom:'1px solid #f1f5f9',
                                    opacity: i === 0 ? 1 : Math.max(0.4, 1 - i * 0.04) }}>
                <div style={{ fontFamily:'monospace', fontSize:12, color:'#3b82f6', fontWeight:600 }}>
                  {Number(entry.latitude).toFixed(6)}, {Number(entry.longitude).toFixed(6)}
                </div>
                <div style={{ fontSize:11, color:'#94a3b8', marginTop:2 }}>
                  {entry.speed_kmh != null ? `${entry.speed_kmh} km/h · ` : ''}
                  {new Date(entry.timestamp).toLocaleTimeString()}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <style>{`
        @keyframes gps-pulse {
          0%,100% { opacity:1; transform:scale(1); }
          50%      { opacity:0.3; transform:scale(1.5); }
        }
      `}</style>
    </div>
  );
}
