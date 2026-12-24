import api from './api';

/* Roles that may see work-logs of others (the API decides exactly which entries). Resources see their own. */
export const WORK_LOG_VIEW_ROLES = ['super_admin', 'management', 'pm', 'bd', 'team_lead'];

const base = (kind, ownerId) => `/${kind === 'contract' ? 'client-services' : 'projects'}/${ownerId}/work-logs`;
/* Status of the task. Keep in sync with WorkLog::STATUSES in the API. */
export const WORK_STATUSES = [
  { key: 'in_progress', label: 'In Progress', color: '#2E6DB4' },
  { key: 'completed',   label: 'Completed',   color: '#1A6B3C' },
  { key: 'on_hold',     label: 'On Hold',     color: '#8B5E0A' },
];
export const workStatus = (key) => WORK_STATUSES.find(s => s.key === key);

const body = (f) => ({ task: f.task.trim(), minutes: f.minutes, status: f.status, work_date: f.date });

const workLogService = {
  getAll: async (kind, ownerId) => (await api.get(base(kind, ownerId))).data,          // { data, meta }
  add:    async (kind, ownerId, form) => (await api.post(base(kind, ownerId), body(form))).data.data,
  update: async (kind, ownerId, id, form) => (await api.put(`${base(kind, ownerId)}/${id}`, body(form))).data.data,
  delete: async (kind, ownerId, id) => { await api.delete(`${base(kind, ownerId)}/${id}`); },

  /* "My Work-Log" page: own entries across all projects, and several entries for one date at once */
  getMine: async (from, to) => (await api.get('/my-work-logs', { params: { from, to } })).data,   // { data, meta:{ projects, ... } }
  addMany: async (date, rows) => (await api.post('/my-work-logs', {
    work_date: date,
    items: rows.map(r => ({ kind: r.kind, id: r.ownerId, task: r.task.trim(), minutes: r.minutes, status: r.status })),
  })).data,
};

/* 150 -> "2h 30m", 60 -> "2h", 45 -> "45m" */
export const fmtMinutes = (m) => {
  const h = Math.floor((m || 0) / 60), r = (m || 0) % 60;
  return h && r ? `${h}h ${r}m` : h ? `${h}h` : `${r}m`;
};

export default workLogService;
