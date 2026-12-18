import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../context/AppContext';
import { Btn, Field, inputStyle } from './UI';
import { resolveCycle, fmtCycleDate, toLocalDate } from '../utils/billingCycle';

/* "Mark as Received" confirmation.
   Asks: "Do you want to add this payment to the current billing cycle?"
     Yes -> received date = today     (counts in the current cycle)
     No  -> received date = due date  (counts in the cycle the payment was due in)
   The server applies the same rule (received_on = "today" | "due_date").
   Used by project payments and digital project billing. `withNotes` adds an optional notes box:
   onChoose(receivedOn, notes). `summary` = optional line that says which payment this is. */
export default function ReceivePaymentModal({ dueDate, onChoose, onCancel, withNotes = false, summary, busy = false, error }) {
  const [notes, setNotes] = useState('');
  const { billingCycle } = useApp();
  const now   = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const cycle = resolveCycle(billingCycle, today);
  const cycleText = `${fmtCycleDate(cycle.start)} - ${fmtCycleDate(cycle.end)}`;

  const due = dueDate ? toLocalDate(dueDate) : null;
  const dueInCycle = due && due >= cycle.start && due < cycle.end;
  const dueCycle   = due ? resolveCycle(null, due) : null;   // automatic 15th-15th cycle of the due date

  const option = (title, text, note) => (
    <div style={{ padding:'10px 12px', borderRadius:8, background:'var(--bg-elevated)', border:'1px solid var(--border)', fontSize:13, lineHeight:1.55 }}>
      <div style={{ fontWeight:700, color:'var(--text)' }}>{title}</div>
      <div style={{ color:'var(--text-muted)' }}>{text}</div>
      {note && <div style={{ color:'#8B5E0A', marginTop:3, fontSize:12 }}>{note}</div>}
    </div>
  );

  return createPortal(
    <div style={{ position:'fixed', inset:0, zIndex:300, background:'rgba(17,24,39,0.5)', backdropFilter:'blur(4px)', display:'flex', alignItems:'center', justifyContent:'center' }}>
      <div className="scale-in" style={{ background:'var(--bg-card)', borderRadius:13, overflow:'hidden', maxWidth:440, width:'100%', boxShadow:'var(--shadow-lg)', margin:20 }}>
        <div style={{ background:'#1B2E6B', padding:'14px 20px' }}>
          <div style={{ fontSize:14, fontWeight:600, color:'#fff' }}>Confirm Action</div>
        </div>
        <div style={{ padding:24 }}>
          {summary && <div style={{ fontSize:14, fontWeight:700, color:'var(--text)', marginBottom:8 }}>{summary}</div>}
          <div style={{ fontSize:14, color:'var(--text)', lineHeight:1.7, marginBottom:12 }}>
            Mark this payment as received? After this the payment is locked (no further edit or delete).
          </div>
          <div style={{ fontSize:14, fontWeight:700, color:'#1B2E6B', lineHeight:1.6, marginBottom:12 }}>
            Do you want to add this payment to the current billing cycle ({cycleText})?
          </div>
          <div style={{ display:'flex', flexDirection:'column', gap:8, marginBottom:20 }}>
            {option('Yes', `Received date = today (${fmtCycleDate(today)}). It counts in the current cycle.`)}
            {option('No',
              due ? `Received date = due date (${fmtCycleDate(due)}).` : 'Not available: this payment has no due date.',
              due && (dueInCycle
                ? 'The due date is also inside the current cycle, so it will still count in the current cycle.'
                : `It will count in the cycle ${fmtCycleDate(dueCycle.start)} - ${fmtCycleDate(dueCycle.end)}.`))}
          </div>
          {withNotes && (
            <div style={{ marginBottom:20 }}>
              <Field label="Notes (optional)">
                <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} maxLength={1000} placeholder="e.g. Transaction ID, paid by PayPal" style={{ ...inputStyle(), resize:'vertical' }}/>
              </Field>
            </div>
          )}
          {error && <div style={{ padding:'8px 12px', borderRadius:7, background:'var(--danger-dim)', color:'var(--danger)', fontSize:13, marginBottom:14 }}>{error}</div>}
          <div style={{ display:'flex', gap:10, justifyContent:'flex-end' }}>
            <Btn variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Btn>
            <Btn variant="outline" onClick={() => onChoose('due_date', notes.trim())} disabled={!due || busy}>No</Btn>
            <Btn variant="success" onClick={() => onChoose('today', notes.trim())} disabled={busy}>Yes</Btn>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
