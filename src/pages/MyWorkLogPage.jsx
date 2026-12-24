import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Btn, Modal, Field, inputStyle, ConfirmModal, EmptyState, PageHeader, Badge, formatDate } from '../components/UI';
import { Plus, Copy, X, Lock, Clock, ChevronLeft, ChevronRight, Save } from 'lucide-react';
import workLogService, { fmtMinutes, WORK_STATUSES, workStatus } from '../services/workLogService';

/* ── dates as "YYYY-MM-DD" ── */
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const weekStart = (s) => { const d = parse(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return iso(d); };   // Monday
const minDate = (...l) => l.sort()[0];
const dayName = (s) => parse(s).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
const timeOf = (isoStr) => new Date(isoStr).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const errorText = (err, fallback) => {
  const e = err.response?.data?.errors;
  if (e) return [...new Set(Object.values(e).flat())].join(' ');
  return err.response?.data?.message || fallback;
};

const HOURS = Array.from({ length: 13 }, (_, i) => i);
const MINUTES = [0, 15, 30, 45];
const keyOf = (kind, id) => `${kind}:${id}`;
let seq = 0;
const newRow = (owner = '') => ({ key: ++seq, owner, task: '', hours: 1, mins: 0, status: 'in_progress' });
const isBlank = (r) => !r.owner && !r.task.trim();

const NAVY = '#1B2E6B', BLUE = '#2E6DB4';

/* "My Work-Log": a resource logs the work of one day on all their projects in one go.
 * Entries are the same as in the Work-Log tab of each project. */
export default function MyWorkLogPage() {
  const navigate = useNavigate();
  const localToday = iso(new Date());

  const [meta, setMeta]         = useState(null);
  const [recent, setRecent]     = useState([]);       // own entries from `recentFrom` to today
  const [loading, setLoading]   = useState(true);
  const [loadErr, setLoadErr]   = useState('');
  const [date, setDate]         = useState(localToday);
  const [rows, setRows]         = useState([newRow()]);
  const [rowErr, setRowErr]     = useState({});
  const [formErr, setFormErr]   = useState('');
  const [notice, setNotice]     = useState('');
  const [saving, setSaving]     = useState(false);
  const [ws, setWs]             = useState(weekStart(localToday));
  const [olderWeek, setOlderWeek] = useState(null);   // entries of a week older than `recent`
  const [edit, setEdit]         = useState(null);
  const [editErr, setEditErr]   = useState({});
  const [editSaving, setEditSaving] = useState(false);
  const [confirmDel, setConfirmDel] = useState(null);
  const [, setTick]             = useState(0);        // re-check the edit lock every minute

  const today     = meta?.today || localToday;
  const backDays  = meta?.backDays || 7;
  const firstDay  = addDays(today, -(backDays - 1));
  const projects  = meta?.projects || [];
  const monthFrom = today.slice(0, 8) + '01';
  const recentFrom = minDate(monthFrom, weekStart(today), addDays(today, -backDays));

  const load = async () => {
    setLoadErr('');
    try {
      const r = await workLogService.getMine(recentFrom, today);
      setRecent(r.data); setMeta(r.meta);
      return r.meta;
    } catch (err) { setLoadErr(errorText(err, 'Could not load your work-log.')); }
    finally { setLoading(false); }
  };
  useEffect(() => {
    load().then(m => {
      if (m?.today && m.today !== localToday) { setDate(m.today); setWs(weekStart(m.today)); }
      if (m?.projects?.length === 1) setRows([newRow(keyOf(m.projects[0].kind, m.projects[0].id))]);
    });
  }, []);
  useEffect(() => { const t = setInterval(() => setTick(n => n + 1), 60000); return () => clearInterval(t); }, []);

  /* a week older than the loaded range is fetched on its own */
  const weekCovered = ws >= recentFrom;
  const loadOlderWeek = async () => {
    if (weekCovered) return;
    try { setOlderWeek((await workLogService.getMine(ws, addDays(ws, 6))).data); }
    catch (err) { setLoadErr(errorText(err, 'Could not load this week.')); }
  };
  useEffect(() => { setOlderWeek(null); loadOlderWeek(); }, [ws]);
  const reload = async () => { await load(); await loadOlderWeek(); };

  const sum = (list) => list.reduce((s, l) => s + l.minutes, 0);
  const locked = (l) => new Date(l.editableUntil) <= new Date();
  const projectName = (k) => projects.find(p => keyOf(p.kind, p.id) === k)?.name;

  /* ── the form ── */
  const setRow = (key, field, value) => {
    setRows(rs => rs.map(r => (r.key === key ? { ...r, [field]: value } : r)));
    setRowErr(e => ({ ...e, [key]: undefined })); setFormErr(''); setNotice('');
  };
  const addRow = () => { setRows(rs => [...rs, newRow()]); setNotice(''); };
  const removeRow = (key) => { setRows(rs => (rs.length > 1 ? rs.filter(r => r.key !== key) : [newRow()])); setRowErr(e => ({ ...e, [key]: undefined })); };

  const copyYesterday = () => {
    const prev = addDays(date, -1);
    const open = new Set(projects.map(p => keyOf(p.kind, p.id)));
    const source = [...recent].filter(l => l.date === prev).sort((a, b) => a.id - b.id);
    const copied = source.filter(l => open.has(keyOf(l.kind, l.ownerId)))
      .map(l => ({ ...newRow(keyOf(l.kind, l.ownerId)), task: l.task, hours: Math.floor(l.minutes / 60), mins: l.minutes % 60,
        status: l.status && l.status !== 'completed' ? l.status : 'in_progress' }));   // a task finished yesterday is not finished again today
    setFormErr('');
    if (!copied.length) { setNotice(`Nothing to copy: no entries on ${formatDate(prev)}.`); return; }
    setRows(rs => [...rs.filter(r => !isBlank(r)), ...copied]);
    setRowErr({});
    setNotice(`${copied.length} entr${copied.length === 1 ? 'y' : 'ies'} copied from ${formatDate(prev)}. Change the task and time if needed, then click "Save All".`);
  };

  const onDay = recent.filter(l => l.date === date);
  const filled = rows.filter(r => !isBlank(r));
  const newMinutes = filled.reduce((s, r) => s + r.hours * 60 + r.mins, 0);
  const dayMinutes = sum(onDay);
  const maxDay = meta?.maxDay || 1440;

  const saveAll = async () => {
    setNotice('');
    const errs = {};
    filled.forEach(r => {
      const e = {};
      const m = r.hours * 60 + r.mins;
      if (!r.owner) e.owner = 'Select a project.';
      if (!r.task.trim()) e.task = 'Write the task.';
      if (m < 15 || m > 720) e.time = '15 min to 12 h.';
      if (Object.keys(e).length) errs[r.key] = e;
    });
    setRowErr(errs);
    if (!filled.length) { setFormErr('Please add at least one entry.'); return; }
    if (date > today) { setFormErr('You cannot log work for a future date.'); return; }
    if (date < firstDay) { setFormErr(`You can log work for today and the last ${backDays - 1} days only.`); return; }
    if (Object.keys(errs).length) { setFormErr('Please fix the rows marked in red.'); return; }
    if (dayMinutes + newMinutes > maxDay) {
      setFormErr(`You already logged ${fmtMinutes(dayMinutes)} on this date. You can add at most ${fmtMinutes(Math.max(0, maxDay - dayMinutes))} more.`);
      return;
    }
    setSaving(true); setFormErr('');
    try {
      const res = await workLogService.addMany(date, filled.map(r => {
        const [kind, ownerId] = r.owner.split(':');
        return { kind, ownerId: Number(ownerId), task: r.task, minutes: r.hours * 60 + r.mins, status: r.status };
      }));
      setRows([newRow(projects.length === 1 ? keyOf(projects[0].kind, projects[0].id) : '')]);
      setRowErr({});
      setNotice(`${res.message} Total on ${formatDate(date)}: ${fmtMinutes(dayMinutes + newMinutes)}.`);
      await reload();
    } catch (err) { setFormErr(errorText(err, 'Failed to save the entries.')); }
    finally { setSaving(false); }
  };

  /* ── edit / delete a saved entry (same 24-hour lock as the project page) ── */
  const openEdit = (l) => { setEditErr({}); setEdit({ ...l, hours: Math.floor(l.minutes / 60), mins: l.minutes % 60, status: l.status || 'in_progress' }); };
  const setE = (k, v) => { setEdit(f => ({ ...f, [k]: v })); setEditErr({}); };
  const saveEdit = async () => {
    const minutes = edit.hours * 60 + edit.mins;
    const e = {};
    if (!edit.task.trim()) e.task = 'Please write the task.';
    if (minutes < 15 || minutes > 720) e.time = 'Time must be between 15 minutes and 12 hours.';
    if (!edit.date || edit.date > today || edit.date < firstDay) e.date = `Pick today or one of the last ${backDays - 1} days.`;
    setEditErr(e);
    if (Object.keys(e).length) return;
    setEditSaving(true);
    try {
      await workLogService.update(edit.kind, edit.ownerId, edit.id, { task: edit.task, minutes, status: edit.status, date: edit.date });
      setEdit(null); await reload();
    } catch (err) { setEditErr({ api: errorText(err, 'Failed to save the entry.') }); }
    finally { setEditSaving(false); }
  };
  const remove = async () => {
    const l = confirmDel; setConfirmDel(null);
    try { await workLogService.delete(l.kind, l.ownerId, l.id); } catch (err) { setLoadErr(errorText(err, 'Failed to delete the entry.')); }
    await reload();
  };

  /* ── summary + week table ── */
  const thisWeek = weekStart(today);
  const stats = [
    { label: 'Today',      value: fmtMinutes(sum(recent.filter(l => l.date === today))),      color: '#1A6B3C', sub: formatDate(today) },
    { label: 'This Week',  value: fmtMinutes(sum(recent.filter(l => l.date >= thisWeek))),    color: BLUE,      sub: `From ${formatDate(thisWeek)}` },
    { label: 'This Month', value: fmtMinutes(sum(recent.filter(l => l.date >= monthFrom))),   color: '#4C3A9E', sub: parse(today).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) },
    { label: 'My Projects', value: projects.length,                                           color: NAVY,      sub: 'Assigned to you' },
  ];
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const weekLogs = weekCovered ? recent.filter(l => l.date >= ws && l.date <= addDays(ws, 6)) : (olderWeek || []);
  const weekRows = useMemo(() => {
    const m = new Map();
    weekLogs.forEach(l => {
      const k = keyOf(l.kind, l.ownerId);
      if (!m.has(k)) m.set(k, { key: k, name: l.ownerName || 'Deleted project', kind: l.kind, days: {} });
      m.get(k).days[l.date] = (m.get(k).days[l.date] || 0) + l.minutes;
    });
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [weekLogs]);
  const dayTotal = (d) => sum(weekLogs.filter(l => l.date === d));
  const canPick = (d) => d >= firstDay && d <= today;

  if (loading) return <Card style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>Loading your work-log…</Card>;

  const cell = { padding: '9px 10px', borderBottom: '1px solid var(--border)', fontSize: 13, textAlign: 'center' };
  const smallBtn = (danger) => ({ padding: '4px 10px', borderRadius: 5, border: danger ? '1px solid #9B1C1C28' : '1px solid var(--border)', background: danger ? 'var(--danger-dim)' : 'var(--bg-elevated)', fontSize: 12, color: danger ? 'var(--danger)' : BLUE, fontWeight: 600, cursor: 'pointer' });
  const dnd = projects.filter(p => p.kind === 'project'), digital = projects.filter(p => p.kind === 'contract');

  return (
    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHeader sub="Log the time you spent on all your projects in one place. Entries also show in the Work-Log tab of each project." />

      {loadErr && <div style={{ padding: '8px 12px', borderRadius: 7, background: 'var(--danger-dim)', color: 'var(--danger)', fontSize: 13 }}>{loadErr}</div>}

      {/* Summary */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 12 }}>
        {stats.map(s => (
          <Card key={s.label} style={{ padding: '12px 14px', borderTop: `3px solid ${s.color}` }}>
            <div style={{ fontSize: 20, fontWeight: 800, color: s.color, lineHeight: 1 }}>{s.value}</div>
            <div style={{ fontSize: 12, color: 'var(--text)', fontWeight: 600, marginTop: 5 }}>{s.label}</div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 1 }}>{s.sub}</div>
          </Card>
        ))}
      </div>

      {projects.length === 0 ? (
        <Card><EmptyState icon="🕒" message="You are not assigned to any project yet. Once a PM adds you to a project, you can log your work here."/></Card>
      ) : (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {/* Form header */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 18px', borderBottom: '1px solid var(--border)', flexWrap: 'wrap' }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: NAVY }}>Log Work</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 12.5, color: 'var(--text-muted)', fontWeight: 600 }}>Date</span>
              <input type="date" value={date} min={firstDay} max={today}
                onChange={e => { if (e.target.value) { setDate(e.target.value); setFormErr(''); setNotice(''); } }}
                style={{ ...inputStyle(), width: 160, padding: '6px 10px', fontSize: 13 }}/>
            </div>
            <div style={{ flex: 1 }}/>
            <Btn variant="ghost" icon={<Copy size={13}/>} onClick={copyYesterday} disabled={saving}>Copy Yesterday</Btn>
          </div>

          {/* Rows */}
          <div style={{ padding: '12px 18px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '230px 1fr 140px 170px 32px', gap: 10, fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.4 }}>
              <span>Project</span><span>Task</span><span>Status</span><span>Time Spent</span><span/>
            </div>
            {rows.map(r => {
              const e = rowErr[r.key] || {};
              return (
                <div key={r.key}>
                  <div style={{ display: 'grid', gridTemplateColumns: '230px 1fr 140px 170px 32px', gap: 10, alignItems: 'start' }}>
                    <select value={r.owner} onChange={ev => setRow(r.key, 'owner', ev.target.value)} style={inputStyle(e.owner)}>
                      <option value="">Select project…</option>
                      {dnd.length > 0 && <optgroup label="Web / Mobile / AI projects">{dnd.map(p => <option key={keyOf(p.kind, p.id)} value={keyOf(p.kind, p.id)}>{p.name}</option>)}</optgroup>}
                      {digital.length > 0 && <optgroup label="Digital projects">{digital.map(p => <option key={keyOf(p.kind, p.id)} value={keyOf(p.kind, p.id)}>{p.name}{p.type ? ` (${p.type})` : ''}</option>)}</optgroup>}
                    </select>
                    <input value={r.task} onChange={ev => setRow(r.key, 'task', ev.target.value)} maxLength={500}
                      placeholder="What did you work on?" style={inputStyle(e.task)}/>
                    <select value={r.status} onChange={ev => setRow(r.key, 'status', ev.target.value)}
                      style={{ ...inputStyle(), color: workStatus(r.status)?.color, fontWeight: 600 }}>
                      {WORK_STATUSES.map(st => <option key={st.key} value={st.key}>{st.label}</option>)}
                    </select>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <select value={r.hours} onChange={ev => setRow(r.key, 'hours', Number(ev.target.value))} style={inputStyle(e.time)}>
                        {HOURS.map(h => <option key={h} value={h}>{h} h</option>)}
                      </select>
                      <select value={r.mins} onChange={ev => setRow(r.key, 'mins', Number(ev.target.value))} style={inputStyle(e.time)}>
                        {MINUTES.map(m => <option key={m} value={m}>{m} min</option>)}
                      </select>
                    </div>
                    <button onClick={() => removeRow(r.key)} title="Remove this row" style={{ height: 36, border: '1px solid var(--border)', borderRadius: 7, background: 'var(--bg-elevated)', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><X size={14}/></button>
                  </div>
                  {(e.owner || e.task || e.time) && (
                    <div style={{ display: 'grid', gridTemplateColumns: '230px 1fr 140px 170px 32px', gap: 10, fontSize: 11.5, color: 'var(--danger)', marginTop: 3 }}>
                      <span>{e.owner}</span><span>{e.task}</span><span/><span>{e.time}</span><span/>
                    </div>
                  )}
                </div>
              );
            })}
            <div>
              <button onClick={addRow} disabled={saving || rows.length >= 20} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 7, border: '1px dashed #2E6DB480', background: 'transparent', color: BLUE, fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>
                <Plus size={13}/>Add Row
              </button>
            </div>
          </div>

          {(formErr || notice) && (
            <div style={{ margin: '0 18px 12px', padding: '8px 12px', borderRadius: 7, fontSize: 13, background: formErr ? 'var(--danger-dim)' : '#EAF6EF', color: formErr ? 'var(--danger)' : '#1A6B3C' }}>{formErr || notice}</div>
          )}

          {/* Footer: totals + save */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '12px 18px', background: 'var(--bg-elevated)', borderTop: '1px solid var(--border)', fontSize: 13, flexWrap: 'wrap' }}>
            <span style={{ color: 'var(--text-muted)' }}>Already logged on {formatDate(date)}: <strong style={{ color: 'var(--text)' }}>{fmtMinutes(dayMinutes)}</strong></span>
            <span style={{ color: 'var(--text-muted)' }}>New: <strong style={{ color: 'var(--text)' }}>{fmtMinutes(newMinutes)}</strong></span>
            <span style={{ color: 'var(--text-muted)' }}>Day total: <strong style={{ color: dayMinutes + newMinutes > maxDay ? 'var(--danger)' : NAVY }}>{fmtMinutes(dayMinutes + newMinutes)}</strong></span>
            <div style={{ flex: 1 }}/>
            <Btn icon={<Save size={13}/>} onClick={saveAll} disabled={saving}>{saving ? 'Saving…' : 'Save All'}</Btn>
          </div>
        </Card>
      )}

      {/* Entries of the selected date */}
      {onDay.length > 0 && (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 18px', background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
            <strong style={{ color: NAVY }}>{dayName(date)}{date === today ? ' · Today' : ''}</strong>
            <span style={{ color: 'var(--text-muted)' }}>{onDay.length} entr{onDay.length === 1 ? 'y' : 'ies'} · <strong style={{ color: 'var(--text)' }}>{fmtMinutes(dayMinutes)}</strong></span>
          </div>
          {onDay.map(l => (
            <div key={l.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '11px 18px', borderBottom: '1px solid var(--border)' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div onClick={() => navigate(l.kind === 'contract' ? `/maintenance/${l.ownerId}` : `/projects/${l.ownerId}`)}
                  style={{ fontSize: 12.5, fontWeight: 700, color: BLUE, marginBottom: 2, cursor: 'pointer', display: 'inline-block' }}>{l.ownerName || 'Deleted project'}</div>
                <div style={{ fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{l.task}</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3, display: 'flex', alignItems: 'center', gap: 4 }}>
                  Added {timeOf(l.createdAt)}
                  {locked(l) ? <><span>·</span><Lock size={10}/>Locked</> : <><span>·</span>Can be changed until {timeOf(l.editableUntil)}</>}
                </div>
              </div>
              {workStatus(l.status) && <div style={{ paddingTop: 2 }}><Badge label={workStatus(l.status).label} color={workStatus(l.status).color}/></div>}
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 14, fontWeight: 800, color: NAVY, whiteSpace: 'nowrap', paddingTop: 2 }}><Clock size={13} color={BLUE}/>{fmtMinutes(l.minutes)}</div>
              {!locked(l) && (
                <div style={{ display: 'flex', gap: 4 }}>
                  <button onClick={() => openEdit(l)} style={smallBtn(false)}>Edit</button>
                  <button onClick={() => setConfirmDel(l)} style={smallBtn(true)}>Delete</button>
                </div>
              )}
            </div>
          ))}
        </Card>
      )}

      {/* Week table */}
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 18px', borderBottom: '1px solid var(--border)' }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: NAVY }}>Week</div>
          <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{formatDate(ws)} – {formatDate(addDays(ws, 6))}</span>
          <div style={{ flex: 1 }}/>
          <Btn variant="ghost" size="sm" icon={<ChevronLeft size={13}/>} onClick={() => setWs(addDays(ws, -7))}>Previous</Btn>
          {ws !== thisWeek && <Btn variant="ghost" size="sm" onClick={() => setWs(thisWeek)}>This Week</Btn>}
          <Btn variant="ghost" size="sm" onClick={() => setWs(addDays(ws, 7))} disabled={ws >= thisWeek}>Next<ChevronRight size={13}/></Btn>
        </div>
        {weekRows.length === 0 ? (
          <EmptyState icon="🗓️" message="No work logged in this week."/>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--bg-elevated)' }}>
                  <th style={{ ...cell, textAlign: 'left', fontSize: 12, color: 'var(--text-muted)' }}>Project</th>
                  {weekDays.map(d => (
                    <th key={d} onClick={() => canPick(d) && (setDate(d), setNotice(''), setFormErr(''), window.scrollTo({ top: 0, behavior: 'smooth' }))}
                      title={canPick(d) ? 'Log work for this day' : undefined}
                      style={{ ...cell, fontSize: 12, color: d === date ? BLUE : 'var(--text-muted)', cursor: canPick(d) ? 'pointer' : 'default', fontWeight: d === date ? 800 : 600 }}>
                      {parse(d).toLocaleDateString('en-IN', { weekday: 'short' })}<br/>
                      <span style={{ fontWeight: 400 }}>{parse(d).getDate()} {parse(d).toLocaleDateString('en-IN', { month: 'short' })}</span>
                    </th>
                  ))}
                  <th style={{ ...cell, fontSize: 12, color: NAVY }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {weekRows.map(r => (
                  <tr key={r.key}>
                    <td style={{ ...cell, textAlign: 'left', fontWeight: 600 }}>{r.name}{r.kind === 'contract' && <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}> · Digital</span>}</td>
                    {weekDays.map(d => <td key={d} style={{ ...cell, color: r.days[d] ? 'var(--text)' : 'var(--text-muted)' }}>{r.days[d] ? fmtMinutes(r.days[d]) : '–'}</td>)}
                    <td style={{ ...cell, fontWeight: 700, color: NAVY }}>{fmtMinutes(Object.values(r.days).reduce((s, m) => s + m, 0))}</td>
                  </tr>
                ))}
                <tr style={{ background: 'var(--bg-elevated)' }}>
                  <td style={{ ...cell, textAlign: 'left', fontWeight: 700 }}>Total</td>
                  {weekDays.map(d => <td key={d} style={{ ...cell, fontWeight: 700 }}>{dayTotal(d) ? fmtMinutes(dayTotal(d)) : '–'}</td>)}
                  <td style={{ ...cell, fontWeight: 800, color: NAVY }}>{fmtMinutes(sum(weekLogs))}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.6 }}>
        You can log work for today and the last {backDays - 1} days. An entry can be changed or deleted for {meta?.editHours || 24} hours after you add it. Click a day in the week table to log work for that day.
      </div>

      {edit && (
        <Modal title="Edit Work-Log Entry" onClose={() => !editSaving && setEdit(null)} width={500}
          footer={<><Btn variant="ghost" onClick={() => setEdit(null)} disabled={editSaving}>Cancel</Btn><Btn onClick={saveEdit} disabled={editSaving}>{editSaving ? 'Saving…' : 'Save'}</Btn></>}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {editErr.api && <div style={{ padding: '8px 12px', borderRadius: 7, background: 'var(--danger-dim)', color: 'var(--danger)', fontSize: 13 }}>{editErr.api}</div>}
            <Field label="Project">
              <input value={edit.ownerName || ''} disabled style={{ ...inputStyle(), background: 'var(--bg-elevated)', color: 'var(--text-muted)' }}/>
            </Field>
            <Field label="Task" required error={editErr.task}>
              <textarea value={edit.task} onChange={e => setE('task', e.target.value)} rows={3} maxLength={500} autoFocus style={{ ...inputStyle(editErr.task), resize: 'vertical' }}/>
            </Field>
            <Field label="Status" required>
              <select value={edit.status} onChange={e => setE('status', e.target.value)} style={inputStyle()}>
                {WORK_STATUSES.map(st => <option key={st.key} value={st.key}>{st.label}</option>)}
              </select>
            </Field>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <Field label="Time Spent" required error={editErr.time}>
                <div style={{ display: 'flex', gap: 6 }}>
                  <select value={edit.hours} onChange={e => setE('hours', Number(e.target.value))} style={inputStyle(editErr.time)}>
                    {HOURS.map(h => <option key={h} value={h}>{h} h</option>)}
                  </select>
                  <select value={edit.mins} onChange={e => setE('mins', Number(e.target.value))} style={inputStyle(editErr.time)}>
                    {MINUTES.map(m => <option key={m} value={m}>{m} min</option>)}
                  </select>
                </div>
              </Field>
              <Field label="Date" required error={editErr.date}>
                <input type="date" value={edit.date} min={firstDay} max={today} onChange={e => setE('date', e.target.value)} style={inputStyle(editErr.date)}/>
              </Field>
            </div>
          </div>
        </Modal>
      )}

      {confirmDel && <ConfirmModal message="Delete this work-log entry?" onConfirm={remove} onCancel={() => setConfirmDel(null)}/>}
    </div>
  );
}
