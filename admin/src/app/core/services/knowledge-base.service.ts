import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { KBEntry, CreateKBInput, UpdateKBInput } from '../models/tenant.model';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class KnowledgeBaseService {
  private http = inject(HttpClient);
  private baseUrl = environment.apiUrl;

  getEntries(tenantId: string, search?: string): Observable<KBEntry[]> {
    const params: Record<string, string> = {};
    if (search) params['search'] = search;
    return this.http.get<KBEntry[]>(`${this.baseUrl}/api/tenants/${tenantId}/knowledge-base`, { params });
  }

  createEntry(tenantId: string, input: CreateKBInput): Observable<KBEntry> {
    return this.http.post<KBEntry>(`${this.baseUrl}/api/tenants/${tenantId}/knowledge-base`, input);
  }

  createFromEscalation(tenantId: string, escalationId: string, input: CreateKBInput): Observable<KBEntry> {
    return this.http.post<KBEntry>(`${this.baseUrl}/api/tenants/${tenantId}/knowledge-base/from-escalation`, {
      escalation_id: escalationId,
      ...input,
    });
  }

  updateEntry(tenantId: string, entryId: string, input: UpdateKBInput): Observable<KBEntry> {
    return this.http.put<KBEntry>(`${this.baseUrl}/api/tenants/${tenantId}/knowledge-base/${entryId}`, input);
  }

  deleteEntry(tenantId: string, entryId: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/api/tenants/${tenantId}/knowledge-base/${entryId}`);
  }
}
