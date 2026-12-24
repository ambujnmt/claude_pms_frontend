import api from './api';

/* Roles that may see work-logs of others (the API decides exactly which entries). Resources see their own. */
export const WORK_LOG_VIEW_ROLES = ['super_admin', 'management', 'pm', 'bd', 'team_lead'];

const base = (kind, ownerId) => `/${kind === 'contract' ? 'client-services' : 'projects'}/${ownerId}/work-logs`;
const body = (f) => ({ task: f.task.trim(), minutes: f.minutes, work_date: f.date });

const workLogService = {
  getAll: async (kind, ownerId) => (await api.get(base(kind, ownerId))).data,          // { data, meta }
  add:    async (kind, ownerId, form) => (await api.post(base(kind, ownerId), body(form))).data.data,
  update: async (kind, ownerId, id, form) => (await api.put(`${base(kind, ownerId)}/${id}`, body(form))).data.data,
  delete: async (kind, ownerId, id) => { await api.delete(`${base(kind, ownerId)}/${id}`); },
};

/* 150 -> "2h 30m", 60 -> "2h", 45 -> "45m" */
export const fmtMinutes = (m) => {
  const h = Math.floor((m || 0) / 60), r = (m || 0) % 60;
  return h && r ? `${h}h ${r}m` : h ? `${h}h` : `${r}m`;
};

export default workLogService;
