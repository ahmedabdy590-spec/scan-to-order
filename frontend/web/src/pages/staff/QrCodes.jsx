import { useCallback, useEffect, useState } from 'react';
import api, { errorMessage } from '../../api/axios';
import { useToast } from '../../components/Toast';

export default function QrCodes() {
  const [rows, setRows] = useState(null);
  const [type, setType] = useState('ALL');
  const [label, setLabel] = useState('');
  const [newType, setNewType] = useState('TABLE');
  const [toast, showToast] = useToast();

  const load = useCallback(() => api.get('/admin/locations/qr-sheet').then(({ data }) => setRows(data)).catch((e) => showToast(errorMessage(e), true)), [showToast]);
  useEffect(() => { load(); }, [load]);

  const add = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/locations', { type: newType, label: label.trim() });
      setLabel('');
      load();
    } catch (err) {
      showToast(errorMessage(err), true);
    }
  };

  const regenerate = async (id, name) => {
    try {
      await api.post(`/admin/locations/${id}/regenerate-qr`);
      showToast(`New QR code for ${name}. Print it and replace the old one.`);
      load();
    } catch (err) {
      showToast(errorMessage(err), true);
    }
  };

  const shown = (rows || []).filter((r) => type === 'ALL' || r.type === type);

  return (
    <main className="page wide">
      {toast}
      <div className="row between no-print" style={{ margin: '6px 4px 14px' }}>
        <h1 style={{ margin: 0 }}>Tables & QR codes</h1>
        <div className="row">
          <div className="chips">
            {[['ALL', 'All'], ['TABLE', 'Tables'], ['ROOM', 'Rooms']].map(([k, l]) => (
              <button key={k} className={`chip${type === k ? ' on' : ''}`} onClick={() => setType(k)}>{l}</button>
            ))}
          </div>
          <button className="primary" onClick={() => window.print()}>Print</button>
        </div>
      </div>
      <form className="glass pad row no-print" style={{ marginBottom: 14 }} onSubmit={add}>
        <select value={newType} onChange={(e) => setNewType(e.target.value)} style={{ width: 130 }} aria-label="Type">
          <option value="TABLE">Table</option>
          <option value="ROOM">Room</option>
        </select>
        <input placeholder={newType === 'TABLE' ? 'Table 41' : 'Room 231'} value={label} onChange={(e) => setLabel(e.target.value)} style={{ width: 200 }} aria-label="Name" />
        <button className="light" disabled={label.trim().length < 2}>Add</button>
        <span className="dim">{rows ? `${shown.length} codes` : 'Loading…'}</span>
      </form>
      <div className="qr-grid">
        {shown.map((r) => (
          <div key={r.id} className="qr-card">
            <img src={r.qrDataUrl} alt={`QR code for ${r.label}`} />
            <b>{r.label}</b>
            <small style={{ color: '#5a463d' }}>Scan to order · Razana Hotel</small>
            <div className="no-print" style={{ marginTop: 8 }}>
              <button className="ghost" style={{ color: '#3b2f2a', borderColor: '#c9b8b4' }} onClick={() => regenerate(r.id, r.label)}>New code</button>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
