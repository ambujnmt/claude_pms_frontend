import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { Card, PageHeader, Table, TR, TD, Badge, formatDate } from '../components/UI';
import { fmtCycleDate } from '../utils/billingCycle';
import { useCyclePayments } from '../utils/cyclePayments';

/* Payments of the CURRENT billing cycle, opened from the Dashboard
   "Payment Status Current Cycle" boxes:  /payments?status=received | pending | overdue
   Filter by project type:  &type=dnd | digital  (default: all)
   Uses the same calculation as the Dashboard (utils/cyclePayments.js), so the totals always match. */

const TABS = [
  { key: 'received', label: 'Received', color: 'var(--success)', title: 'Total Received In Current Cycle',        empty: 'No payment has been received in this cycle yet.' },
  { key: 'pending',  label: 'Pending',  color: 'var(--warning)', title: 'Total Pending In Current Cycle',         empty: 'No pending payments in this cycle.' },
  { key: 'overdue',  label: 'Overdue',  color: 'var(--danger)',  title: 'Total Overdue Amount In Current Cycle',  empty: 'No overdue payments in this cycle.' },
];

/* DND = Design & Development projects (Projects page: Web, Mobile, AI/ML ...); Digital = recurring contracts (Digital page) */
const KINDS = [
  { key: 'all',     label: 'All Projects',     color: '#1B2E6B', test: () => true },
  { key: 'dnd',     label: 'DND Projects',     color: '#2E6DB4', test: (p) => !p.isDigital },
  { key: 'digital', label: 'Digital Projects', color: '#1A6B3C', test: (p) => p.isDigital },
];

const DAY = 24 * 60 * 60 * 1000;

export default function PaymentsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { fmtUsd, usdTotal, fmtPayment, refreshLiveData, dataLoading } = useApp();

  /* same live refresh as the Dashboard, so the list is never older than the boxes */
  useEffect(() => { if (refreshLiveData) refreshLiveData(); }, [refreshLiveData]);

  const status = TABS.some(t => t.key === params.get('status')) ? params.get('status') : 'pending';
  const tab = TABS.find(t => t.key === status);
  const kindKey = KINDS.some(k => k.key === params.get('type')) ? params.get('type') : 'all';
  const kind = KINDS.find(k => k.key === kindKey);
  /* keep both choices in the URL, so the page can be shared or refreshed */
  const go = (st, ty) => setParams(ty === 'all' ? { status: st } : { status: st, type: ty });

  const { today, cycle, received, pending, overdue } = useCyclePayments();
  const all = { received, pending, overdue };
  const groups = Object.fromEntries(TABS.map(t => [t.key, all[t.key].filter(kind.test)]));
  const amt = (p) => p.amount;

  const rows = [...groups[status]].sort((a, b) => status === 'received'
    ? b.received - a.received                     // latest received first
    : a.due - b.due);                             // earliest due first
  const totals = usdTotal(rows, amt);

  const cycleText = `${fmtCycleDate(cycle.start)} - ${fmtCycleDate(cycle.end)}`;
  const openProject = (p) => navigate(p.link);

  if (dataLoading) {
    return <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>Loading payments…</div>;
  }

  return (
    <div className="fade-in">
      <PageHeader sub={`Payment Status Current Cycle (${cycleText})`} />

      {/* Project type filter - the boxes, the list and the total below all follow it */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px' }}>Project type</span>
        <div style={{ display: 'flex', gap: 2, background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 10, padding: 4 }}>
          {KINDS.map(k => {
            const on = k.key === kindKey;
            const n = all[status].filter(k.test).length;
            return (
              <button key={k.key} onClick={() => go(status, k.key)}
                style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '7px 14px', borderRadius: 7, border: 'none', cursor: 'pointer', background: on ? k.color : 'transparent', color: on ? '#fff' : 'var(--text-muted)', fontSize: 13, fontWeight: on ? 700 : 500, fontFamily: 'var(--font-body)' }}>
                {k.label}
                <span style={{ fontSize: 11, fontWeight: 700, padding: '1px 7px', borderRadius: 10, background: on ? 'rgba(255,255,255,0.22)' : 'var(--bg-elevated)', color: on ? '#fff' : 'var(--text-muted)' }}>{n}</span>
              </button>
            );
          })}
        </div>
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          {kindKey === 'dnd' ? 'Design & Development projects: Web, Mobile, AI/ML and others on the Projects page'
            : kindKey === 'digital' ? 'Recurring Digital projects: SEO, PPC, social media, hosting and others'
            : 'DND (Design & Development) and Digital projects together, same as the Dashboard'}
        </span>
      </div>

      {/* Summary boxes - same numbers as the Dashboard; click to switch */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12, marginBottom: 18 }}>
        {TABS.map(t => {
          const list = groups[t.key];
          const active = t.key === status;
          return (
            <Card key={t.key} hover onClick={() => go(t.key, kindKey)}
              style={{ padding: '14px 16px', cursor: 'pointer', textAlign: 'center', borderTop: `3px solid ${active ? t.color : 'transparent'}`, background: active ? 'var(--bg-elevated)' : undefined }}>
              <div style={{ fontSize: 20, fontWeight: 800, color: t.color, lineHeight: 1.3 }}>{fmtUsd(usdTotal(list, amt).total)}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>{t.title}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2, opacity: 0.8 }}>{list.length} payment{list.length !== 1 ? 's' : ''}{kindKey !== 'all' ? ` · ${kind.label}` : ''}</div>
            </Card>
          );
        })}
      </div>

      {totals.missing > 0 && (
        <div style={{ fontSize: 12, color: 'var(--warning)', background: '#FFF8E6', border: '1px solid #F0D9A0', borderRadius: 7, padding: '7px 10px', marginBottom: 12 }}>
          {totals.missing} payment{totals.missing !== 1 ? 's have' : ' has'} no USD value yet, so {totals.missing !== 1 ? 'they are' : 'it is'} listed below but not included in the USD total.
        </div>
      )}

      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <Table headers={['Project', 'Client', 'Type', 'Amount', 'Amount (USD)', 'Due Date', ...(status === 'received' ? ['Received Date'] : []), 'Status', 'Notes']}>
          {rows.length === 0 && (
            <TR><td colSpan={9} style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>{kindKey === 'all' ? tab.empty : tab.empty.replace(' in this cycle', ` for ${kind.label} in this cycle`)}</td></TR>
          )}
          {rows.map(p => {
            const usd = usdTotal([p], amt);
            const daysLate = status === 'overdue' ? Math.round((today - p.due) / DAY) : 0;
            return (
              <TR key={p.key} onClick={() => openProject(p)}>
                <TD>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ width: 3, height: 22, borderRadius: 3, background: p.projectColor || '#2E6DB4', flexShrink: 0 }} />
                    <span style={{ fontWeight: 600, color: '#2E6DB4' }}>{p.projectName}</span>
                    {kindKey === 'all' && <Badge label={p.isDigital ? 'Digital' : 'DND'} color={p.isDigital ? '#1A6B3C' : '#2E6DB4'} />}
                  </div>
                </TD>
                <TD><span style={{ color: 'var(--text-muted)' }}>{p.clientName || '—'}</span></TD>
                <TD><span style={{ color: 'var(--text-muted)' }}>{p.type || '—'}</span></TD>
                <TD><strong>{fmtPayment(p, p)}</strong></TD>
                <TD>{usd.missing
                  ? <span title="No USD value for this payment yet" style={{ color: 'var(--text-muted)' }}>USD pending</span>
                  : <strong style={{ color: tab.color }}>{fmtUsd(usd.total)}</strong>}
                </TD>
                <TD><span style={{ color: 'var(--text-muted)' }}>{p.date ? formatDate(p.date) : '—'}</span></TD>
                {status === 'received' && <TD><span style={{ color: 'var(--text-muted)' }}>{p.received ? formatDate(p.receivedDate || p.date) : '—'}</span></TD>}
                <TD>
                  <Badge label={tab.label} color={tab.color} />
                  {daysLate > 0 && <div style={{ fontSize: 11, color: 'var(--danger)', marginTop: 3 }}>{daysLate} day{daysLate !== 1 ? 's' : ''} late</div>}
                </TD>
                <TD><span style={{ color: 'var(--text-muted)' }}>{p.notes || '—'}</span></TD>
              </TR>
            );
          })}
          {rows.length > 0 && (
            <tr style={{ background: 'var(--bg-elevated)' }}>
              <td colSpan={4} style={{ padding: '10px 14px', fontSize: 13, fontWeight: 700, textAlign: 'right' }}>Total{kindKey !== 'all' ? ` ${kind.label}` : ''} ({rows.length} payment{rows.length !== 1 ? 's' : ''})</td>
              <td style={{ padding: '10px 14px', fontSize: 13, fontWeight: 800, color: tab.color }}>{fmtUsd(totals.total)}</td>
              <td colSpan={status === 'received' ? 4 : 3} />
            </tr>
          )}
        </Table>
      </Card>

      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 10 }}>
        Click a row to open that project's payments. Unpaid Digital bills are converted to USD at today's live rate. Unpaid amounts from earlier cycles are not included, same as the Dashboard. The Dashboard boxes always show All Projects.
      </div>
    </div>
  );
}
