import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Timer, Plus } from 'lucide-react';
import { Card, Btn } from './UI';
import workLogService, { fmtMinutes } from '../services/workLogService';

const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const weekStartOf = (s) => { const [y, m, d] = s.split('-').map(Number); const t = new Date(y, m - 1, d); t.setDate(t.getDate() - ((t.getDay() + 6) % 7)); return iso(t); };

/* Small dashboard box for resources: today's and this week's logged time + a link to "My Work-Log". */
export default function MyWorkLogBox() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);

  useEffect(() => {
    const today = iso(new Date());
    workLogService.getMine(weekStartOf(today), today)
      .then(r => {
        const t = r.meta?.today || today, ws = weekStartOf(t);
        const sum = (f) => r.data.filter(f).reduce((s, l) => s + l.minutes, 0);
        setData({ today: sum(l => l.date === t), week: sum(l => l.date >= ws), projects: r.meta?.projects?.length || 0 });
      })
      .catch(() => setData(null));
  }, []);

  if (!data || data.projects === 0) return null;

  return (
    <Card style={{ padding: '12px 18px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 16, borderLeft: '3px solid #1A6B3C' }}>
      <div style={{ width: 34, height: 34, borderRadius: 9, background: '#EAF6EF', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Timer size={17} color="#1A6B3C"/>
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: '#1B2E6B' }}>My Work-Log</div>
        <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
          {data.today
            ? <>Today: <strong style={{ color: 'var(--text)' }}>{fmtMinutes(data.today)}</strong> logged</>
            : <span style={{ color: '#8B5E0A', fontWeight: 600 }}>You have not logged any work today.</span>}
          {' · '}This week: <strong style={{ color: 'var(--text)' }}>{fmtMinutes(data.week)}</strong>
        </div>
      </div>
      <Btn icon={<Plus size={13}/>} onClick={() => navigate('/my-work-log')}>Log Work</Btn>
    </Card>
  );
}
