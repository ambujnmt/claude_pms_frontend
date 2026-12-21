import { useEffect, useState } from 'react';
import { Card, Btn, Modal, Field, inputStyle, ConfirmModal, ActionMenu, EmptyState, formatDate } from './UI';
import { Plus, CalendarDays } from 'lucide-react';
import followUpService, { MAX_COMMENT } from '../services/followUpService';

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/* same order as the API: newest follow-up date first, then the one added last */
const sorted = (list) => [...list].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
const errorText = (err, fallback) => {
  const e = err.response?.data?.errors;
  return e ? Object.values(e).flat().join(' ') : (err.response?.data?.message || fallback);
};

/* Follow-up list of a project + the add / edit popup.
 * addRequest: goes up by one each time the "Follow-up" button is clicked -> opens the popup.
 * onLastChange: receives the latest follow-up (or null) after every change, so the project card stays up to date. */
export default function ProjectFollowUps({ projectId, addRequest, onLastChange }) {
  const [items, setItems]     = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');
  const [form, setForm]       = useState(null);        // null = popup closed; form.id = editing
  const [formErr, setFormErr] = useState({});
  const [saving, setSaving]   = useState(false);
  const [confirmDel, setConfirmDel] = useState(null);

  useEffect(() => {
    let live = true;
    setLoading(true); setError('');
    followUpService.getAll(projectId)
      .then(list => live && setItems(list))
      .catch(err => live && setError(errorText(err, 'Could not load follow-ups.')))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [projectId]);

  const openAdd = () => { setFormErr({}); setForm({ comment:'', date: today() }); };
  useEffect(() => { if (addRequest > 0) openAdd(); }, [addRequest]);

  const openEdit = (f) => { setFormErr({}); setForm({ id: f.id, comment: f.comment, date: f.date }); };
  const set = (k, v) => { setForm(f => ({ ...f, [k]: v })); setFormErr(e => ({ ...e, [k]: undefined })); };

  const save = async () => {
    const e = {};
    if (!form.comment.trim()) e.comment = 'Please write a comment.';
    if (!form.date)           e.date = 'Please select a date.';
    setFormErr(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      const saved = form.id ? await followUpService.update(projectId, form.id, form) : await followUpService.add(projectId, form);
      const list = sorted([...items.filter(f => f.id !== saved.id), saved]);
      setItems(list); setError(''); onLastChange(list[0] || null);
      setForm(null);
    } catch (err) { setFormErr({ api: errorText(err, 'Failed to save the follow-up.') }); }
    finally { setSaving(false); }
  };

  const remove = async () => {
    const id = confirmDel;
    setConfirmDel(null);
    try {
      await followUpService.delete(projectId, id);
      const list = sorted(items.filter(f => f.id !== id));
      setItems(list); setError(''); onLastChange(list[0] || null);
    } catch (err) { setError(errorText(err, 'Failed to delete the follow-up.')); }
  };

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14 }}>
        <div style={{ fontSize:13, color:'var(--text-muted)' }}>{loading ? '' : `${items.length} follow-up${items.length !== 1 ? 's' : ''}`}</div>
        <Btn icon={<Plus size={13}/>} onClick={openAdd}>Add Follow-up</Btn>
      </div>

      {error && <div style={{ padding:'8px 12px', borderRadius:7, background:'var(--danger-dim)', color:'var(--danger)', fontSize:13, marginBottom:12 }}>{error}</div>}

      {loading ? <Card style={{ padding:24, textAlign:'center', color:'var(--text-muted)', fontSize:14 }}>Loading follow-ups…</Card>
      : items.length === 0 ? (!error && <EmptyState icon="💬" message="No follow-ups yet."/>)
      : (
        <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
          {items.map(f => (
            <Card key={f.id} style={{ padding:'14px 18px' }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:14 }}>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:6, fontSize:13, fontWeight:700, color:'#2E6DB4', marginBottom:6 }}>
                    <CalendarDays size={13}/>{formatDate(f.date)}
                  </div>
                  <p style={{ fontSize:14, color:'var(--text)', lineHeight:1.7, margin:0, whiteSpace:'pre-wrap', overflowWrap:'anywhere' }}>{f.comment}</p>
                  <div style={{ fontSize:12, color:'var(--text-muted)', marginTop:6 }}>Added by {f.addedBy || 'Unknown'} on {formatDate(f.createdAt)}</div>
                </div>
                {f.canEdit && <ActionMenu onEdit={() => openEdit(f)} onDelete={() => setConfirmDel(f.id)}/>}
              </div>
            </Card>
          ))}
        </div>
      )}

      {form && (
        <Modal title={form.id ? 'Edit Follow-up' : 'Add Follow-up'} onClose={() => !saving && setForm(null)} width={480}
          footer={<><Btn variant="ghost" onClick={() => setForm(null)} disabled={saving}>Cancel</Btn><Btn onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Btn></>}>
          <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
            {formErr.api && <div style={{ padding:'8px 12px', borderRadius:7, background:'var(--danger-dim)', color:'var(--danger)', fontSize:13 }}>{formErr.api}</div>}
            <Field label="Comment" required error={formErr.comment}>
              <textarea value={form.comment} onChange={e => set('comment', e.target.value)} rows={5} maxLength={MAX_COMMENT} autoFocus
                placeholder="What was discussed, and what is next?" style={{ ...inputStyle(formErr.comment), resize:'vertical' }}/>
            </Field>
            <Field label="Follow-up Date" required error={formErr.date}>
              <input type="date" value={form.date} onChange={e => set('date', e.target.value)} style={inputStyle(formErr.date)}/>
            </Field>
          </div>
        </Modal>
      )}

      {confirmDel && <ConfirmModal message="Delete this follow-up?" onConfirm={remove} onCancel={() => setConfirmDel(null)}/>}
    </div>
  );
}
