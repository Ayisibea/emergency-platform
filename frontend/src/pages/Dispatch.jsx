import { useEffect, useState, useRef } from 'react';
import { incidentOpen, vehicleList } from '../services/api';
import { io } from 'socket.io-client';

const TYPE_COLOR = { medical:'#10b981', fire:'#ef4444', crime:'#3b82f6', accident:'#f59e0b', other:'#94a3b8' };

export default function Dispatch() {
  const mapRef      = useRef(null);
  const mapObj      = useRef(null);
  const markers     = useRef({});
  const socketRef   = useRef(null);

  const [incidents,    setIncidents]    = useState([]);
  const [selected,     setSelected]     = useState(null);
  const [liveLog,      setLiveLog]      = useState([]);

  // Init Leaflet map
  useEffect(() => {
    if (mapObj.current || !mapRef.current) return;
    const L = window.L;
    if (!L) return;

    mapObj.current = L.map(mapRef.current).setView([5.6037, -0.1870], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors', maxZoom: 19,
    }).addTo(mapObj.current);

    return () => {
      if (mapObj.current) { mapObj.current.remove(); mapObj.current = null; }
    };
  }, []);

  // Load open incidents
  useEffect(() => {
    incidentOpen().then(setIncidents).catch(console.error);
  }, []);

  // Plot incident markers on map
  useEffect(() => {
    const L = window.L;
    if (!mapObj.current || !L) return;
    incidents.forEach(inc => {
      const key = `inc_${inc.incident_id}`;
      if (markers.current[key]) markers.current[key].remove();
      const color = TYPE_COLOR[inc.incident_type] || '#94a3b8';
      const icon = L.divIcon({
        className: '',
        html: `<div style="width:14px;height:14px;border-radius:50%;background:${color};border:3px solid #fff;box-shadow:0 0 6px rgba(0,0,0,0.3)"></div>`,
        iconSize: [14,14], iconAnchor: [7,7],
      });
      markers.current[key] = L.marker([parseFloat(inc.latitude), parseFloat(inc.longitude)], { icon })
        .addTo(mapObj.current)
        .bindPopup(`<strong>${inc.incident_type.toUpperCase()}</strong><br>${inc.citizen_name}<br><span style="color:#64748b">${inc.status}</span>`);
    });
  }, [incidents]);

  // Subscribe to WebSocket when incident selected
  useEffect(() => {
    if (!selected) return;
    if (socketRef.current) socketRef.current.disconnect();
    const token = localStorage.getItem('token');
    const socket = io('http://localhost:3003', { auth: { token } });
    socketRef.current = socket;
    socket.emit('subscribe:incident', selected.incident_id);

    socket.on('location:update', (data) => {
      setLiveLog(prev => [data, ...prev.slice(0, 19)]);
      const L = window.L;
      if (!mapObj.current || !L) return;
      const key = `veh_${data.vehicle_id}`;
      const icon = L.divIcon({
        className: '',
        html: `<div style="width:20px;height:20px;background:#3b82f6;border-radius:50%;border:3px solid #fff;display:flex;align-items:center;justify-content:center;font-size:10px;box-shadow:0 0 8px rgba(59,130,246,0.5)">🚑</div>`,
        iconSize: [20,20], iconAnchor: [10,10],
      });
      if (markers.current[key]) {
        markers.current[key].setLatLng([data.latitude, data.longitude]);
      } else {
        markers.current[key] = L.marker([data.latitude, data.longitude], { icon }).addTo(mapObj.current);
      }
      mapObj.current.panTo([data.latitude, data.longitude]);
    });

    return () => { socket.disconnect(); };
  }, [selected]);

  const selectIncident = (inc) => {
    setSelected(inc);
    setLiveLog([]);
    if (mapObj.current) {
      mapObj.current.setView([parseFloat(inc.latitude), parseFloat(inc.longitude)], 14);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-header-left">
          <h1>Live Dispatch Tracking</h1>
          <p>Real-time vehicle locations — click an incident to track</p>
        </div>
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'300px 1fr', gap:20, height:'calc(100vh - 200px)' }}>

        {/* left panel */}
        <div style={{ display:'flex', flexDirection:'column', gap:14, overflow:'hidden' }}>

          {/* incident list */}
          <div className="card" style={{ flex:'0 0 auto', maxHeight:'55%', display:'flex', flexDirection:'column' }}>
            <div className="card-header">
              <h3>Active Incidents</h3>
              <span style={{ fontSize:12, color:'#94a3b8' }}>{incidents.length} open</span>
            </div>
            <div style={{ overflowY:'auto', flex:1 }}>
              {incidents.length === 0 ? (
                <div className="empty-state" style={{ padding:20 }}>No active incidents</div>
              ) : incidents.map(inc => (
                <div key={inc.incident_id}
                  onClick={() => selectIncident(inc)}
                  style={{
                    padding:'12px 16px', cursor:'pointer', borderBottom:'1px solid #e2e8f0',
                    background: selected?.incident_id === inc.incident_id ? '#eff6ff' : '#fff',
                    borderLeft: selected?.incident_id === inc.incident_id ? '3px solid #3b82f6' : '3px solid transparent',
                  }}>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:3 }}>
                    <span style={{ fontWeight:600, fontSize:12, textTransform:'capitalize', color: TYPE_COLOR[inc.incident_type] }}>
                      {inc.incident_type}
                    </span>
                    <span className={`badge badge-${inc.status}`} style={{ fontSize:10 }}>{inc.status}</span>
                  </div>
                  <div style={{ fontSize:12, color:'#0f172a' }}>{inc.citizen_name}</div>
                  {inc.responder_name && (
                    <div style={{ fontSize:11, color:'#94a3b8', marginTop:2 }}>→ {inc.responder_name}</div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* live GPS log */}
          <div className="card" style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden' }}>
            <div className="card-header">
              <h3>GPS Feed</h3>
              {selected && <span style={{ fontSize:11, color:'#10b981', fontWeight:600 }}>● LIVE</span>}
            </div>
            <div style={{ overflowY:'auto', flex:1, padding:'0 16px' }}>
              {!selected && <div style={{ padding:'16px 0', color:'#94a3b8', fontSize:12 }}>Select an incident above to start tracking</div>}
              {liveLog.length === 0 && selected && (
                <div style={{ padding:'16px 0', color:'#94a3b8', fontSize:12 }}>Waiting for GPS updates...</div>
              )}
              {liveLog.map((u, i) => (
                <div key={i} style={{ padding:'8px 0', borderBottom:'1px solid #f1f5f9' }}>
                  <div style={{ fontFamily:'monospace', fontSize:12, color:'#3b82f6', fontWeight:500 }}>
                    {parseFloat(u.latitude).toFixed(5)}, {parseFloat(u.longitude).toFixed(5)}
                  </div>
                  <div style={{ fontSize:11, color:'#94a3b8', marginTop:2 }}>
                    {u.speed_kmh ? `${u.speed_kmh} km/h · ` : ''}{new Date(u.timestamp).toLocaleTimeString()}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* map */}
        <div style={{ borderRadius:'var(--radius-lg)', overflow:'hidden', border:'1px solid var(--border)', boxShadow:'var(--shadow)' }}>
          <div ref={mapRef} style={{ width:'100%', height:'100%' }} />
        </div>
      </div>
    </div>
  );
}
