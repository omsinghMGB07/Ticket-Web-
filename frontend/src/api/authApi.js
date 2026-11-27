import axiosClient from './axiosClient';

export async function loginRequest(credentials) {
  const { data } = await axiosClient.post('/auth/login', credentials);
  return data;
}

export async function registerRequest(payload) {
  const { data } = await axiosClient.post('/auth/register', payload);
  return data;
}

export async function fetchCurrentUserRequest() {
  const { data } = await axiosClient.get('/auth/me');
  return data.user;
}
