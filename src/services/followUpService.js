import api from './api';

/* Only these roles see follow-ups. Keep in sync with App\Models\ProjectFollowUp::ROLES */
export const FOLLOW_UP_ROLES = ['super_admin', 'management', 'bd', 'pm'];
export const MAX_COMMENT = 2000;

const body = (f) => ({ comment: f.comment.trim(), follow_up_date: f.date });

const followUpService = {
  getAll: async (projectId) => (await api.get(`/projects/${projectId}/follow-ups`)).data.data,
  add:    async (projectId, form) => (await api.post(`/projects/${projectId}/follow-ups`, body(form))).data.data,
  update: async (projectId, id, form) => (await api.put(`/projects/${projectId}/follow-ups/${id}`, body(form))).data.data,
  delete: async (projectId, id) => { await api.delete(`/projects/${projectId}/follow-ups/${id}`); },
};

export default followUpService;
