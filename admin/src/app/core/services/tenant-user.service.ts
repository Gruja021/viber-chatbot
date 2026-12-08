import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface TenantUser {
  id: string;
  tenant_id: string;
  email: string;
  name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateTenantUserInput {
  email: string;
  password: string;
  name: string;
}

@Injectable({ providedIn: 'root' })
export class TenantUserService {
  private http = inject(HttpClient);
  private baseUrl = environment.apiUrl;

  getUsers(tenantId: string): Observable<TenantUser[]> {
    return this.http.get<TenantUser[]>(`${this.baseUrl}/api/tenants/${tenantId}/users`);
  }

  createUser(tenantId: string, input: CreateTenantUserInput): Observable<TenantUser> {
    return this.http.post<TenantUser>(`${this.baseUrl}/api/tenants/${tenantId}/users`, input);
  }

  deleteUser(tenantId: string, userId: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/api/tenants/${tenantId}/users/${userId}`);
  }
}
