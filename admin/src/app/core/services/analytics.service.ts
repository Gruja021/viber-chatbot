import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AnalyticsDashboard, AnalyticsSummary, AnalyticsPeriod } from '../models/tenant.model';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private http = inject(HttpClient);
  private baseUrl = environment.apiUrl;

  getDashboard(tenantId: string, period: AnalyticsPeriod = '30d'): Observable<AnalyticsDashboard> {
    return this.http.get<AnalyticsDashboard>(`${this.baseUrl}/api/tenants/${tenantId}/analytics`, {
      params: { period },
    });
  }

  getSummary(tenantId: string, period: AnalyticsPeriod = '30d'): Observable<AnalyticsSummary> {
    return this.http.get<AnalyticsSummary>(`${this.baseUrl}/api/tenants/${tenantId}/analytics/summary`, {
      params: { period },
    });
  }
}
