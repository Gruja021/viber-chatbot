import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Escalation, EscalationStats } from '../models/tenant.model';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class PortalEscalationService {
  private http = inject(HttpClient);
  private baseUrl = environment.apiUrl;

  getEscalations(options: { resolved?: boolean; limit?: number; offset?: number; types?: string[] } = {}): Observable<Escalation[]> {
    const params: Record<string, string> = {};
    if (options.resolved !== undefined) params['resolved'] = String(options.resolved);
    if (options.limit !== undefined) params['limit'] = String(options.limit);
    if (options.offset !== undefined) params['offset'] = String(options.offset);
    if (options.types && options.types.length > 0) params['types'] = options.types.join(',');
    return this.http.get<Escalation[]>(`${this.baseUrl}/api/portal/escalations`, { params });
  }

  getStats(): Observable<EscalationStats> {
    return this.http.get<EscalationStats>(`${this.baseUrl}/api/portal/escalations/stats`);
  }

  markResolved(escalationId: string, knowledgeBaseEntryId?: string): Observable<Escalation> {
    const body: Record<string, string> = {};
    if (knowledgeBaseEntryId) body['knowledge_base_entry_id'] = knowledgeBaseEntryId;
    return this.http.patch<Escalation>(`${this.baseUrl}/api/portal/escalations/${escalationId}`, body);
  }

  deleteEscalation(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/api/portal/escalations/${id}`);
  }

  deleteResolved(): Observable<{ deleted: number }> {
    return this.http.delete<{ deleted: number }>(`${this.baseUrl}/api/portal/escalations/resolved`);
  }
}
