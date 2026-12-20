import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface PortalLoginRequest {
  slug: string;
  email: string;
  password: string;
}

export interface PortalLoginResponse {
  token: string;
  tenant_id: string;
  tenant_slug: string;
  firm_name: string;
  user_id: string;
  email: string;
  name: string;
}

export interface PortalMeResponse {
  user: {
    id: string;
    tenant_id: string;
    email: string;
    name: string;
    is_active: boolean;
    created_at: string;
    updated_at: string;
  };
  tenant: {
    id: string;
    slug: string;
    firm_name: string;
  } | null;
}

@Injectable({ providedIn: 'root' })
export class PortalService {
  private http = inject(HttpClient);
  private baseUrl = environment.apiUrl;

  login(req: PortalLoginRequest): Observable<PortalLoginResponse> {
    return this.http.post<PortalLoginResponse>(`${this.baseUrl}/api/portal/login`, req);
  }

  getMe(): Observable<PortalMeResponse> {
    return this.http.get<PortalMeResponse>(`${this.baseUrl}/api/portal/me`);
  }

  forgotPassword(slug: string, email: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.baseUrl}/api/portal/forgot-password`, { slug, email });
  }

  resetPassword(token: string, password: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.baseUrl}/api/portal/reset-password`, { token, password });
  }

  changePassword(currentPassword: string, newPassword: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.baseUrl}/api/portal/change-password`, {
      current_password: currentPassword,
      new_password: newPassword,
    });
  }
}
