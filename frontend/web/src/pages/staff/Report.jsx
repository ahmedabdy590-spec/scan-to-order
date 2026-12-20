import { useEffect, useState } from 'react';
import api, { errorMessage } from '../../api/axios';
import { kes, METHOD_LABEL, time, todayNairobi } from '../../lib/format';

export default function Report() {
  const [date, setDate] = useState(todayNairobi());
  const [report, setReport] = useState(null);
  const [payments, setPayments] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    Promise.all([api.get(`/admin/reports/daily?date=${date}`), api.get(`/admin/payments?date=${date}`)])
      .then(([r, p]) => { setReport(r.data); setPayments(p.data); })
      .catch((e) => setError(errorMessage(e)));
  }, [date]);

  const max = Math.max(1, ...(report?.topItems || []).map((t) => t.quantity));
  return (
    <main className="page wide">
      <div className="row between" style={{ margin: '6px 4px 14px' }}>
        <h1 style={{ margin: 0 }}>Sales</h1>
        <input type="date" value={date} max={todayNairobi()} onChange={(e) => setDate(e.target.value)} style={{ width: 200 }} aria-label="Day" />
      </div>
      {error && <p className="glass pad">{error}</p>}
      {report && (
        <>
          <div className="kpis">
            <div className="kpi glass"><b>{kes(report.salesKes)}</b><span>Takings</span></div>
            {['MPESA', 'CASH', 'CARD', 'ROOM_CHARGE'].map((m) => (
              <div key={m} className="kpi glass"><b>{kes(report.byMethod[m] || 0)}</b><span>{METHOD_LABEL[m]}</span></div>
            ))}
            <div className="kpi glass"><b>{report.orders}</b><span>Orders</span></div>
          </div>
          <div className="grid" style={{ marginTop: 14 }}>
            <section className="glass pad">
              <h3>Top dishes</h3>
              {report.topItems.length === 0 && <p className="dim">No orders on this day.</p>}
              {report.topItems.map((t) => (
                <div key={t.name} style={{ margin: '8px 0' }}>
                  <div className="row between"><span>{t.name}</span><b>{t.quantity}</b></div>
                  <div style={{ height: 8, borderRadius: 8, background: 'rgba(255,255,255,.12)' }}>
                    <div style={{ width: `${(t.quantity / max) * 100}%`, height: '100%', borderRadius: 8, background: 'var(--copper)' }} />
                  </div>
                </div>
              ))}
            </section>
            <section className="glass pad">
              <h3>Payments</h3>
              <div className="scroll">
                <table>
                  <thead><tr><th>Time</th><th>Order</th><th>Method</th><th>Amount</th><th>Status</th></tr></thead>
                  <tbody>
                    {payments.length === 0 && <tr><td colSpan={5} className="dim">None.</td></tr>}
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td>{time(p.createdAt)}</td>
                        <td>#{p.order.number} {p.order.location?.label}</td>
                        <td>{METHOD_LABEL[p.method]}{p.mpesaReceipt && <div className="dim">{p.mpesaReceipt}</div>}{p.recordedBy && <div className="dim">by {p.recordedBy.name}</div>}</td>
                        <td>{kes(p.amountKes)}</td>
                        <td><span className={`pill ${p.status === 'PAID' ? 'ok' : p.status === 'FAILED' ? 'bad' : ''}`}>{p.status.toLowerCase()}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      )}
    </main>
  );
}
