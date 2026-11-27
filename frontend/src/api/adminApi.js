import axiosClient from './axiosClient';

export async function fetchAdminStats() {
  const { data } = await axiosClient.get('/admin/stats');
  return data;
}

export async function fetchAdminTickets(params = {}) {
  const { data } = await axiosClient.get('/admin/tickets', { params });
  return data;
}

export async function fetchAdminTicketById(ticketId) {
  const { data } = await axiosClient.get(`/admin/tickets/${ticketId}`);
  return data.ticket;
}

export async function updateAdminTicketStatus(ticketId, status) {
  const { data } = await axiosClient.patch(`/admin/tickets/${ticketId}/status`, { status });
  return data.ticket;
}

export async function updateAdminTicketPriority(ticketId, priority) {
  const { data } = await axiosClient.patch(`/admin/tickets/${ticketId}/priority`, { priority });
  return data.ticket;
}

export async function updateAdminTicket(ticketId, payload) {
  const { data } = await axiosClient.patch(`/admin/tickets/${ticketId}`, payload);
  return data.ticket;
}

export async function fetchAdminActivityLogs(params = {}) {
  const { data } = await axiosClient.get('/admin/activity', { params });
  return data;
}

export async function fetchAdminUsers(params = {}) {
  const { data } = await axiosClient.get('/admin/users', { params });
  return data.users;
}
