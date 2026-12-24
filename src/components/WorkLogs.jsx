import { useEffect, useMemo, useState } from 'react';
import { Card, Btn, Modal, Field, inputStyle, ConfirmModal, EmptyState, Avatar, Badge, formatDate } from './UI';
import { Plus, Lock, Download, Clock } from 'lucide-react';
import workLogService, { fmtMinutes, WORK_STATUSES, workStatus } from '../services/workLogService';

const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const weekStart = (s) => { const d = parse(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return iso(d); };   // Monday
const dayName = (s) => parse(s).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
const timeOf = (isoStr) => new Date(isoStr).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const errorText = (err, fallback) => {
  const e = err.response?.data?.errors;
  return e ? Object.values(e).flat().join(' ') : (err.response?.data?.message || fallback);
};
const sortLogs = (list) => [...list].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);

const PERIODS = [
  { key: 'week',      label: 'This Week' },
  { key: 'lastweek',  label: 'Last Week' },
  { key: 'month',     label: 'This Month' },
  { key: 'lastmonth', label: 'Last Month' },
  { key: 'all',       label: 'All Time' },
];
function periodRange(key, today) {
  const t = parse(today);
  if (key === 'week')      return [weekStart(today), today];
  if (key === 'lastweek')  { const s = addDays(weekStart(today), -7); return [s, addDays(s, 6)]; }
  if (key === 'month')     return [iso(new Date(t.getFullYear(), t.getMonth(), 1)), today];
  if (key === 'lastmonth') return [iso(new Date(t.getFullYear(), t.getMonth() - 1, 1)), iso(new Date(t.getFullYear(), t.getMonth(), 0))];
  return ['0000-01-01', '9999-12-31'];
}
const HOURS = Array.from({ length: 13 }, (_, i) => i);
const MINUTES = [0, 15, 30, 45];

/* Work-log of a DND project (kind="project") or a digital project (kind="contract").
 * addRequest: goes up by one on every click of the "Work-Log" button -> opens the popup for resources.
 * The API decides which entries come back: all, the viewer's team, or only their own. */
export default function WorkLogs({ kind, ownerId, ownerName, addRequest, currentUserId }) {
  const [logs, setLogs]       = useState([]);
  const [meta, setMeta]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');
  const [period, setPeriod]   = useState('month');
  const [person, setPerson]   = useState('all');
  const [form, setForm]       = useState(null);         // null = popup closed; form.id = editing
  const [formErr, setFormErr] = useState({});
  const [saving, setSaving]   = useState(false);
  const [confirmDel, setConfirmDel] = useState(null);
  const [, setTick]           = useState(0);            // re-check the 1-day edit lock every minute

  const load = async () => {
    setLoading(true); setError('');
    try { const r = await workLogService.getAll(kind, ownerId); setLogs(r.data); setMeta(r.meta); }
    catch (err) { setError(errorText(err, 'Could not load the work-log.')); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [kind, ownerId]);
  useEffect(() => { const t = setInterval(() => setTick(n => n + 1), 60000); return () => clearInterval(t); }, []);

  const today = meta?.today || iso(new Date());
  const firstDay = addDays(today, -((meta?.backDays || 7) - 1));
  const canLog = !!meta?.canLog;
  const seesOthers = meta && meta.scope !== 'own' && meta.scope !== 'none';
  const locked = (l) => new Date(l.editableUntil) <= new Date();

  const openAdd = () => { setFormErr({}); setForm({ task: '', hours: 1, mins: 0, status: 'in_progress', date: today }); };
  useEffect(() => { if (addRequest > 0 && canLog) openAdd(); }, [addRequest, canLog]);
  const openEdit = (l) => { setFormErr({}); setForm({ id: l.id, task: l.task, hours: Math.floor(l.minutes / 60), mins: l.minutes % 60, status: l.status || 'in_progress', date: l.date }); };
  const set = (k, v) => { setForm(f => ({ ...f, [k]: v })); setFormErr(e => ({ ...e, [k]: undefined, time: k === 'hours' || k === 'mins' ? undefined : e.time, api: undefined })); };

  const save = async () => {
    const minutes = form.hours * 60 + form.mins;
    const e = {};
    if (!form.task.trim()) e.task = 'Please write the task.';
    if (minutes < 15 || minutes > 720) e.time = 'Time must be between 15 minutes and 12 hours.';
    if (!form.date) e.date = 'Please select a date.';
    else if (form.date > today) e.date = 'You cannot log work for a future date.';
    else if (form.date < firstDay) e.date = `You can log work for today and the last ${(meta?.backDays || 7) - 1} days only.`;
    setFormErr(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      const data = { task: form.task, minutes, status: form.status, date: form.date };
      const saved = form.id ? await workLogService.update(kind, ownerId, form.id, data) : await workLogService.add(kind, ownerId, data);
      setLogs(prev => sortLogs([...prev.filter(l => l.id !== saved.id), saved]));
      setForm(null);
    } catch (err) { setFormErr({ api: errorText(err, 'Failed to save the entry.') }); }
    finally { setSaving(false); }
  };

  const remove = async () => {
    const id = confirmDel; setConfirmDel(null);
    try { await workLogService.delete(kind, ownerId, id); setLogs(prev => prev.filter(l => l.id !== id)); }
    catch (err) { setError(errorText(err, 'Failed to delete the entry.')); load(); }
  };

  /* ── filters and totals ── */
  const people = useMemo(() => {
    const m = new Map();
    logs.forEach(l => { if (!m.has(l.userId)) m.set(l.userId, { id: l.userId, name: l.userName || 'Unknown', role: l.userRole }); });
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [logs]);
  const [from, to] = periodRange(period, today);
  const shown = logs.filter(l => l.date >= from && l.date <= to && (person === 'all' || String(l.userId) === String(person)));
  const sum = (list) => list.reduce((s, l) => s + l.minutes, 0);
  const base = person === 'all' ? logs : logs.filter(l => String(l.userId) === String(person));   // the boxes follow the resource filter
  const ws = weekStart(today), ms = today.slice(0, 8) + '01';
  const stats = [
    { label: 'Total Hours',    value: sum(base),                                   color: '#1B2E6B', sub: 'All time' },
    { label: 'This Week',      value: sum(base.filter(l => l.date >= ws)),         color: '#2E6DB4', sub: `From ${formatDate(ws)}` },
    { label: 'This Month',     value: sum(base.filter(l => l.date >= ms)),         color: '#4C3A9E', sub: parse(today).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) },
    seesOthers
      ? { label: 'Resources',  value: null, count: new Set(base.map(l => l.userId)).size, color: '#1A6B3C', sub: 'Who logged time' }
      : { label: 'Today',      value: sum(base.filter(l => l.date === today)),           color: '#1A6B3C', sub: formatDate(today) },
  ];
  const byPerson = seesOthers && person === 'all'
    ? people.map(p => ({ ...p, minutes: sum(shown.filter(l => l.userId === p.id)) })).filter(p => p.minutes > 0).sort((a, b) => b.minutes - a.minutes)
    : [];
  const maxPerson = Math.max(1, ...byPerson.map(p => p.minutes));
  const days = [...new Set(shown.map(l => l.date))];

  const exportCsv = () => {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [['Date', 'Resource', 'Task', 'Status', 'Hours', 'Time'].join(','),
      ...shown.map(l => [l.date, q(l.userName), q(l.task), q(workStatus(l.status)?.label), (l.minutes / 60).toFixed(2), fmtMinutes(l.minutes)].join(',')),
      ['', '', 'Total', '', (sum(shown) / 60).toFixed(2), fmtMinutes(sum(shown))].join(',')];
    const url = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `work-log-${(ownerName || 'project').replace(/[^\w-]+/g, '-').toLowerCase()}-${period}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  if (loading) return <Card style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>Loading work-log…</Card>;
  if (meta?.scope === 'none') return <Card><EmptyState icon="🕒" message={error || 'The work-log of this project is shown to its resources, its PM and BD owners, and their managers.'}/></Card>;

  const pill = (on) => ({ padding: '6px 12px', borderRadius: 7, border: 'none', cursor: 'pointer', fontSize: 12.5, fontWeight: on ? 700 : 500, fontFamily: 'var(--font-body)', background: on ? '#1B2E6B' : 'transparent', color: on ? '#fff' : 'var(--text-muted)' });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Summary */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 12 }}>
        {stats.map(s => (
          <Card key={s.label} style={{ padding: '12px 14px', borderTop: `3px solid ${s.color}` }}>
            <div style={{ fontSize: 20, fontWeight: 800, color: s.color, lineHeight: 1 }}>{s.value === null ? s.count : fmtMinutes(s.value)}</div>
            <div style={{ fontSize: 12, color: 'var(--text)', fontWeight: 600, marginTop: 5 }}>{s.label}</div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 1 }}>{s.sub}</div>
          </Card>
        ))}
      </div>

      {/* Toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 2, background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 9, padding: 3 }}>
          {PERIODS.map(p => <button key={p.key} onClick={() => setPeriod(p.key)} style={pill(period === p.key)}>{p.label}</button>)}
        </div>
        {seesOthers && people.length > 0 && (
          <select value={person} onChange={e => setPerson(e.target.value)} style={{ ...inputStyle(), width: 200, padding: '6px 10px', fontSize: 13 }}>
            <option value="all">All resources</option>
            {people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        <div style={{ flex: 1 }}/>
        {seesOthers && shown.length > 0 && <Btn variant="ghost" icon={<Download size={13}/>} onClick={exportCsv}>Export CSV</Btn>}
        {canLog && <Btn icon={<Plus size={13}/>} onClick={openAdd}>Log Work</Btn>}
      </div>

      {error && <div style={{ padding: '8px 12px', borderRadius: 7, background: 'var(--danger-dim)', color: 'var(--danger)', fontSize: 13 }}>{error}</div>}

      {/* Hours per resource (managers) */}
      {byPerson.length > 1 && (
        <Card style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#1B2E6B', marginBottom: 10 }}>Hours by Resource · {PERIODS.find(p => p.key === period).label}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {byPerson.map(p => (
              <div key={p.id} onClick={() => setPerson(String(p.id))} title="Show only this resource" style={{ display: 'grid', gridTemplateColumns: '170px 1fr 70px', alignItems: 'center', gap: 12, cursor: 'pointer', fontSize: 13 }}>
                <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                <div style={{ height: 8, borderRadius: 4, background: 'var(--bg-elevated)', overflow: 'hidden' }}>
                  <div style={{ width: `${(p.minutes / maxPerson) * 100}%`, height: '100%', background: '#2E6DB4', borderRadius: 4 }}/>
                </div>
                <strong style={{ textAlign: 'right' }}>{fmtMinutes(p.minutes)}</strong>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Entries, one block per day */}
      {shown.length === 0
        ? <Card><EmptyState icon="🕒" message={logs.length ? 'No entries in this period.' : canLog ? 'No work logged yet. Click "Log Work" to add your first entry.' : 'No work has been logged on this project yet.'}/></Card>
        : (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {days.map(d => {
            const list = shown.filter(l => l.date === d);
            return (
              <div key={d}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 18px', background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
                  <strong style={{ color: '#1B2E6B' }}>{dayName(d)}{d === today ? ' · Today' : ''}</strong>
                  <span style={{ color: 'var(--text-muted)' }}>{list.length} entr{list.length === 1 ? 'y' : 'ies'} · <strong style={{ color: 'var(--text)' }}>{fmtMinutes(sum(list))}</strong></span>
                </div>
                {list.map(l => (
                  <div key={l.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '11px 18px', borderBottom: '1px solid var(--border)' }}>
                    {seesOthers && <Avatar user={{ name: l.userName || '?' }} size={28}/>}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      {seesOthers && <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 2 }}>{l.userName}{String(l.userId) === String(currentUserId) ? ' (you)' : ''} <span style={{ fontWeight: 400, color: 'var(--text-muted)', textTransform: 'capitalize' }}>· {(l.userRole || '').replace(/_/g, ' ')}</span></div>}
                      <div style={{ fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{l.task}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3, display: 'flex', alignItems: 'center', gap: 4 }}>
                        Added {timeOf(l.createdAt)}
                        {String(l.userId) === String(currentUserId) && (locked(l)
                          ? <><span>·</span><Lock size={10}/>Locked</>
                          : <><span>·</span>Can be changed until {timeOf(l.editableUntil)}</>)}
                      </div>
                    </div>
                    {workStatus(l.status) && <div style={{ paddingTop: 2 }}><Badge label={workStatus(l.status).label} color={workStatus(l.status).color}/></div>}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 14, fontWeight: 800, color: '#1B2E6B', whiteSpace: 'nowrap', paddingTop: 2 }}><Clock size={13} color="#2E6DB4"/>{fmtMinutes(l.minutes)}</div>
                    {(l.canEdit && !locked(l) || l.canDelete && (String(l.userId) !== String(currentUserId) || !locked(l))) && (
                      <div style={{ display: 'flex', gap: 4 }}>
                        {l.canEdit && !locked(l) && <button onClick={() => openEdit(l)} style={{ padding: '4px 10px', borderRadius: 5, border: '1px solid var(--border)', background: 'var(--bg-elevated)', fontSize: 12, color: '#2E6DB4', fontWeight: 600, cursor: 'pointer' }}>Edit</button>}
                        <button onClick={() => setConfirmDel(l.id)} style={{ padding: '4px 10px', borderRadius: 5, border: '1px solid #9B1C1C28', background: 'var(--danger-dim)', fontSize: 12, color: 'var(--danger)', fontWeight: 600, cursor: 'pointer' }}>Delete</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            );
          })}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: '11px 18px', fontSize: 13.5 }}>
            <span style={{ color: 'var(--text-muted)' }}>Total ({shown.length} entr{shown.length === 1 ? 'y' : 'ies'})</span>
            <strong style={{ color: '#1B2E6B' }}>{fmtMinutes(sum(shown))}</strong>
          </div>
        </Card>
      )}

      {form && (
        <Modal title={form.id ? 'Edit Work-Log Entry' : 'Log Work'} subtitle={form.id ? undefined : 'Add the time you spent on this project'} onClose={() => !saving && setForm(null)} width={500}
          footer={<><Btn variant="ghost" onClick={() => setForm(null)} disabled={saving}>Cancel</Btn><Btn onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Btn></>}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {formErr.api && <div style={{ padding: '8px 12px', borderRadius: 7, background: 'var(--danger-dim)', color: 'var(--danger)', fontSize: 13 }}>{formErr.api}</div>}
            <Field label="Project">
              <input value={ownerName || ''} disabled style={{ ...inputStyle(), background: 'var(--bg-elevated)', color: 'var(--text-muted)' }}/>
            </Field>
            <Field label="Task" required error={formErr.task}>
              <textarea value={form.task} onChange={e => set('task', e.target.value)} rows={3} maxLength={500} autoFocus
                placeholder="What did you work on?" style={{ ...inputStyle(formErr.task), resize: 'vertical' }}/>
            </Field>
            <Field label="Status" required>
              <div style={{ display: 'flex', gap: 6 }}>
                {WORK_STATUSES.map(st => (
                  <button key={st.key} type="button" onClick={() => set('status', st.key)}
                    style={{ flex: 1, padding: '7px 0', borderRadius: 7, cursor: 'pointer', fontSize: 13, fontWeight: 600, fontFamily: 'var(--font-body)',
                      border: `1.5px solid ${form.status === st.key ? st.color : 'var(--border)'}`, background: form.status === st.key ? `${st.color}15` : 'var(--bg-card)', color: form.status === st.key ? st.color : 'var(--text-muted)' }}>
                    {st.label}
                  </button>
                ))}
              </div>
            </Field>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <Field label="Time Spent" required error={formErr.time}>
                <div style={{ display: 'flex', gap: 6 }}>
                  <select value={form.hours} onChange={e => set('hours', Number(e.target.value))} style={inputStyle(formErr.time)}>
                    {HOURS.map(h => <option key={h} value={h}>{h} h</option>)}
                  </select>
                  <select value={form.mins} onChange={e => set('mins', Number(e.target.value))} style={inputStyle(formErr.time)}>
                    {MINUTES.map(m => <option key={m} value={m}>{m} min</option>)}
                  </select>
                </div>
              </Field>
              <Field label="Date" required error={formErr.date}>
                <input type="date" value={form.date} min={firstDay} max={today} onChange={e => set('date', e.target.value)} style={inputStyle(formErr.date)}/>
              </Field>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.6 }}>
              You can log work for today and the last {(meta?.backDays || 7) - 1} days. An entry can be changed or deleted for {meta?.editHours || 24} hours after you add it.
            </div>
          </div>
        </Modal>
      )}

      {confirmDel && <ConfirmModal message="Delete this work-log entry?" onConfirm={remove} onCancel={() => setConfirmDel(null)}/>}
    </div>
  );
}
