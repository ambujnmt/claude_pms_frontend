import api from './api';
import { toISO } from '../utils/billingCycle';

const clientServiceApi = {

  getAll: async (clientId = null) => {
    const url = clientId ? `/client-services?client_id=${clientId}` : '/client-services';
    const { data } = await api.get(url);
    return data.data;
  },

  getById: async (id) => {
    const { data } = await api.get(`/client-services/${id}`);
    return data.data;
  },

  create: async (payload) => {
    const { data } = await api.post('/client-services', toSnake(payload));
    return data.data;
  },

  update: async (id, payload) => {
    const { data } = await api.put(`/client-services/${id}`, toSnake(payload));
    return data.data;
  },

  /* Mark one bill of the contract as received. receivedOn: "today" | "due_date" (same rule as project payments).
     Returns the refreshed contract. */
  receivePayment: async (id, { dueDate, receivedOn, notes }) => {
    const { data } = await api.post(`/client-services/${id}/payments`, {
      due_date: dueDate, received_on: receivedOn, received_date: toISO(new Date()), notes: notes || null,
    });
    return data.data;
  },

  delete: async (id) => {
    await api.delete(`/client-services/${id}`);
  },
};

function toSnake(cs) {
  return {
    client_id:       cs.clientId ? parseInt(cs.clientId) : undefined,
    bd_owner_id:     cs.bdOwner ? parseInt(cs.bdOwner) : null,
    pm_owner_id:     cs.pmOwner ? parseInt(cs.pmOwner) : null,
    resources:       (cs.resources || []).map(id => parseInt(id)),
    service_type_id: cs.serviceId ? parseInt(cs.serviceId) : null,
    name:            cs.name,
    contract_type:   cs.contractType,
    monthly_amount:  parseFloat(cs.monthlyAmount) || 0,
    currency_id:     cs.currencyId ? parseInt(cs.currencyId) : null,
    billing_cycle:   cs.billingCycle,
    payment_method:  cs.paymentMethod || null,
    status:          cs.status,
    start_date:      cs.startDate,
    renewal_date:    cs.renewalDate || null,
    reporting_day:   cs.reportingDay ? parseInt(cs.reportingDay) : null,
    notes:           cs.notes,
  };
}

export default clientServiceApi;
