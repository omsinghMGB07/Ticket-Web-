import axiosClient from './axiosClient';

export async function fetchUserStats() {
  const { data } = await axiosClient.get('/tickets/stats');
  return data;
}

export async function fetchTickets(params = {}) {
  const { data } = await axiosClient.get('/tickets', { params });
  return data;
}

export async function createTicket(payload) {
  const { data } = await axiosClient.post('/tickets', payload);
  return data.ticket;
}

export async function fetchTicketById(ticketId) {
  const { data } = await axiosClient.get(`/tickets/${ticketId}`);
  return data.ticket;
}

export async function updateTicket(ticketId, payload) {
  const { data } = await axiosClient.put(`/tickets/${ticketId}`, payload);
  return data.ticket;
}

export async function deleteTicket(ticketId) {
  await axiosClient.delete(`/tickets/${ticketId}`);
}

export async function fetchTicketComments(ticketId) {
  const { data } = await axiosClient.get(`/tickets/${ticketId}/comments`);
  return data.comments;
}

export async function addTicketComment(ticketId, body) {
  const { data } = await axiosClient.post(`/tickets/${ticketId}/comments`, { body });
  return data.comment;
}

export async function fetchTicketActivity(ticketId) {
  const { data } = await axiosClient.get(`/tickets/${ticketId}/activity`);
  return data.activities;
}
