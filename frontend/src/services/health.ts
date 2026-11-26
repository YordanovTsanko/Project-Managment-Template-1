import axios from 'axios';
import { API_BASE } from './api';

/** True only when GET /api/health reports a healthy backend (database connected). */
export async function checkHealth(signal?: AbortSignal) {
  const res = await axios.get(`${API_BASE}/api/health`, { timeout: 8000, signal, validateStatus: () => true });
  return res.status === 200 && res.data?.data?.status === 'ok';
}
