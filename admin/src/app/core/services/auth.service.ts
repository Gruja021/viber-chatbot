import { Injectable, signal, computed } from '@angular/core';

export type UserRole = 'admin' | 'tenant';

export interface TenantSession {
  tenantId: string;
  tenantSlug: string;
  firmName: string;
  userId: string;
  email: string;
  name: string;
}

const TOKEN_KEY = 'auth_token';
const ROLE_KEY = 'auth_role';
const SESSION_KEY = 'tenant_session';

// Migrate old key on module load
if (typeof localStorage !== 'undefined') {
  const oldToken = localStorage.getItem('admin_api_token');
  if (oldToken && !localStorage.getItem(TOKEN_KEY)) {
    localStorage.setItem(TOKEN_KEY, oldToken);
    localStorage.setItem(ROLE_KEY, 'admin');
    localStorage.removeItem('admin_api_token');
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private tokenSignal = signal<string | null>(localStorage.getItem(TOKEN_KEY));
  private roleSignal = signal<UserRole | null>(localStorage.getItem(ROLE_KEY) as UserRole | null);
  private tenantSessionSignal = signal<TenantSession | null>(
    (() => {
      try {
        const raw = localStorage.getItem(SESSION_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    })()
  );

  readonly isLoggedIn = computed(() => !!this.tokenSignal());
  readonly isAdmin = computed(() => this.isLoggedIn() && this.roleSignal() === 'admin');
  readonly isTenant = computed(() => this.isLoggedIn() && this.roleSignal() === 'tenant');
  readonly role = computed(() => this.roleSignal());
  readonly tenantSession = computed(() => this.tenantSessionSignal());

  getToken(): string | null {
    return this.tokenSignal();
  }

  loginAdmin(token: string): void {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(ROLE_KEY, 'admin');
    localStorage.removeItem(SESSION_KEY);
    this.tokenSignal.set(token);
    this.roleSignal.set('admin');
    this.tenantSessionSignal.set(null);
  }

  loginTenant(token: string, session: TenantSession): void {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(ROLE_KEY, 'tenant');
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    this.tokenSignal.set(token);
    this.roleSignal.set('tenant');
    this.tenantSessionSignal.set(session);
  }

  /** @deprecated Use loginAdmin() instead */
  login(token: string): void {
    this.loginAdmin(token);
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ROLE_KEY);
    localStorage.removeItem(SESSION_KEY);
    this.tokenSignal.set(null);
    this.roleSignal.set(null);
    this.tenantSessionSignal.set(null);
  }
}
