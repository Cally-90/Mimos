// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const state = vi.hoisted(() => ({
  user: null as null | { id: string },
  role: 'user'
}));

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: {
      getUser: vi.fn().mockImplementation(() => Promise.resolve({ data: { user: state.user } }))
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          single: vi.fn().mockImplementation(() => Promise.resolve({
            data: state.user ? { role: state.role, status: 'active' } : null
          }))
        })
      })
    })
  })
}));

import { middleware } from '@/middleware';

function request(path: string): NextRequest {
  return new NextRequest(`http://localhost:3000${path}`);
}

describe('proteção de rotas no middleware', () => {
  beforeEach(() => { state.user = null; state.role = 'user'; });

  it('redireciona anónimos de /dashboard para /login', async () => {
    const response = await middleware(request('/dashboard'));
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toContain('/login');
    expect(response.headers.get('location')).toContain('next=%2Fdashboard');
  });

  it('impede um utilizador comum de aceder a /admin', async () => {
    state.user = { id: 'user-id' };
    state.role = 'user';
    const response = await middleware(request('/admin'));
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('http://localhost:3000/dashboard');
  });

  it('permite que um admin chegue a /admin', async () => {
    state.user = { id: 'admin-id' };
    state.role = 'admin';
    const response = await middleware(request('/admin'));
    expect(response.headers.get('location')).toBeNull();
  });
});
