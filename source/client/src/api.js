import axios from 'axios';

export const api = axios.create({ withCredentials: true });

export function errorMessage(error, fallback = 'Something went wrong. Please try again.') {
  return error?.response?.data?.message || fallback;
}

export function fieldErrors(error) {
  return error?.response?.data?.errors || {};
}
