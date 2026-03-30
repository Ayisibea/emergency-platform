import { useEffect, useState } from 'react';
import { incidentList, incidentCreate, incidentUpdateStatus } from '../services/api';

// System Admins log ALL incident types (they receive calls from citizens)
const ALL_TYPES = ['medical','fire','crime','accident','other'];
const STATUSES  = ['created','dispatched','in_progress','resolved'];

function LogIncidentModal({ onClose, onDone }) {
  const [form, setForm] = useState({
    citizen_name:'', citizen_phone:'', incident_type:'medical',
    latitude:'', longitude:'', notes:''
  });
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');
  const set = (k,v) => setForm(f => ({...f, [k]:v}));

  const submit = async (e) => {
    e.preventDefault(); setError(''); setLoading(true);
    try {
      const result = await incidentCreate({
        ...form,
        latitude:  parseFloat(form.latitude),
        longitude: parseFloat(form.longitude),
      });
      onDone(result);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  return (
    <div className="modal-overlay" onClick={e => e.target===e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <h2>Log New Incident</h2>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        <form onSubmit={submit}>
          <div className="modal-body">
            {error && <div className="alert alert-error">{error}</div>}
            <div style={{ background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:8, padding:'10px 14px', fontSize:12, color:'#1e40af', marginBottom:12 }}>
              📞 Recording a citizen emergency call — the citizen does not log in to the system.
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Citizen Name *</label>
                <input className="form-control" required value={form.citizen_name} onChange={e=>set('citizen_name',e.target.value)} placeholder="Kwame Mensah" />
              </div>
              <div className="form-group">
                <label className="form-label">Citizen Phone</label>
                <input className="form-control" value={form.citizen_phone} onChange={e=>set('citizen_phone',e.target.value)} placeholder="+233..." />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Incident Type *</label>
              <select className="form-control" value={form.incident_type} onChange={e=>set('incident_type',e.target.value)}>
                {ALL_TYPES.map(t=><option key={t} value={t}>{t.charAt(0).toUpperCase()+t.slice(1)}</option>)}
              </select>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Latitude *</label>
                <input className="form-control" required type="number" step="any" value={form.latitude} onChange={e=>set('latitude',e.target.value)} placeholder="5.6037" />
              </div>
              <div className="form-group">
                <label className="form-label">Longitude *</label>
                <input className="form-control" required type="number" step="any" value={form.longitude} onChange={e=>set('longitude',e.target.value)} placeholder="-0.1870" />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Notes</label>
              <textarea className="form-control" rows={3} value={form.notes} onChange={e=>set('notes',e.target.value)} placeholder="Additional details from caller..." style={{resize:'vertical'}} />
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading}>{loading ? 'Dispatching...' : 'Log & Dispatch'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Incidents() {
  const [incidents,  setIncidents]  = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [showModal,  setShowModal]  = useState(false);
  const [filter,     setFilter]     = useState('all');
  const [successMsg, setSuccessMsg] = useState('');

  const load = () => {
    setLoading(true);
    incidentList().then(setIncidents).catch(console.error).finally(()=>setLoading(false));
  };
  useEffect(()=>{ load(); },[]);

  const handleDone = (result) => {
    setShowModal(false);
    const msg = result.responder
      ? `Incident logged and dispatched to: ${result.responder.name}`
      : 'Incident logged. No available responder found — please assign manually.';
    setSuccessMsg(msg);
    setTimeout(()=>setSuccessMsg(''), 8000);
    load();
  };

  const handleStatus = async (id, status) => {
    try { await incidentUpdateStatus(id, status); load(); }
    catch (err) { alert(err.message); }
  };

  const filtered = filter === 'all' ? incidents : incidents.filter(i => i.status === filter);

  return (
    <div>
      <div className="page-header">
        <div className="page-header-left">
          <h1>Incidents</h1>
          <p>Log emergency calls received from citizens and track dispatch status</p>
        </div>
        <button className="btn btn-primary" onClick={()=>setShowModal(true)}>+ Log Incident</button>
      </div>

      {successMsg && <div className="alert alert-success mb-4">{successMsg}</div>}

      <div className="filter-bar">
        {['all',...STATUSES].map(s=>(
          <button key={s} onClick={()=>setFilter(s)}
            className={`btn btn-sm ${filter===s?'btn-primary':'btn-ghost'}`}
            style={{textTransform:'capitalize'}}>
            {s.replace('_',' ')}
          </button>
        ))}
      </div>

      <div className="card">
        {loading ? (
          <div className="empty-state">Loading incidents...</div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">No incidents found</div>
        ) : (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Type</th><th>Citizen</th><th>Phone</th>
                  <th>Location</th><th>Assigned Unit</th>
                  <th>Status</th><th>Logged At</th><th>Update Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(i=>(
                  <tr key={i.incident_id}>
                    <td style={{fontWeight:500, textTransform:'capitalize', color:'#0f172a'}}>{i.incident_type}</td>
                    <td style={{color:'#0f172a'}}>{i.citizen_name}</td>
                    <td>{i.citizen_phone||'—'}</td>
                    <td style={{fontFamily:'monospace', fontSize:11}}>{parseFloat(i.latitude).toFixed(4)}, {parseFloat(i.longitude).toFixed(4)}</td>
                    <td>{i.responder_name || <span style={{color:'#94a3b8'}}>Unassigned</span>}</td>
                    <td><span className={`badge badge-${i.status}`}>{i.status.replace('_',' ')}</span></td>
                    <td style={{color:'#94a3b8'}}>{new Date(i.created_at).toLocaleString()}</td>
                    <td>
                      {i.status !== 'resolved' && (
                        <select className="form-control" value={i.status}
                          style={{width:130, fontSize:12, padding:'4px 8px'}}
                          onChange={e=>handleStatus(i.incident_id, e.target.value)}>
                          {STATUSES.map(s=><option key={s} value={s}>{s.replace('_',' ')}</option>)}
                        </select>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && <LogIncidentModal onClose={()=>setShowModal(false)} onDone={handleDone} />}
    </div>
  );
}
