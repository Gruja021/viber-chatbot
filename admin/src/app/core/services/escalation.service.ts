import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Escalation, EscalationStats } from '../models/tenant.model';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class EscalationService {
  private http = inject(HttpClient);
  private baseUrl = environment.apiUrl;

  getEscalations(tenantId: string, options: { resolved?: boolean; limit?: number; offset?: number } = {}): Observable<Escalation[]> {
    const params: Record<string, string> = {};
    if (options.resolved !== undefined) params['resolved'] = String(options.resolved);
    if (options.limit !== undefined) params['limit'] = String(options.limit);
    if (options.offset !== undefined) params['offset'] = String(options.offset);
    return this.http.get<Escalation[]>(`${this.baseUrl}/api/tenants/${tenantId}/escalations`, { params });
  }

  getStats(tenantId: string): Observable<EscalationStats> {
    return this.http.get<EscalationStats>(`${this.baseUrl}/api/tenants/${tenantId}/escalations/stats`);
  }

  markResolved(tenantId: string, escalationId: string, knowledgeBaseEntryId?: string): Observable<Escalation> {
    const body: Record<string, string> = {};
    if (knowledgeBaseEntryId) body['knowledge_base_entry_id'] = knowledgeBaseEntryId;
    return this.http.patch<Escalation>(`${this.baseUrl}/api/tenants/${tenantId}/escalations/${escalationId}`, body);
  }

  deleteEscalation(tenantId: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/api/tenants/${tenantId}/escalations/${id}`);
  }

  deleteResolved(tenantId: string): Observable<{ deleted: number }> {
    return this.http.delete<{ deleted: number }>(`${this.baseUrl}/api/tenants/${tenantId}/escalations/resolved`);
  }
}
