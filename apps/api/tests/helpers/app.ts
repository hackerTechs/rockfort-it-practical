import supertest from 'supertest';
import { createApp } from '../../src/app';

export const app = createApp();
export const api = supertest(app);

/** supertest request with a bearer token pre-set. */
export function authed(token: string) {
  return {
    get: (url: string) => api.get(url).set('Authorization', `Bearer ${token}`),
    post: (url: string) => api.post(url).set('Authorization', `Bearer ${token}`),
    patch: (url: string) => api.patch(url).set('Authorization', `Bearer ${token}`),
    delete: (url: string) => api.delete(url).set('Authorization', `Bearer ${token}`),
  };
}
