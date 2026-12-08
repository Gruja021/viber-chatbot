import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AnalyticsDashboard, AnalyticsSummary, AnalyticsPeriod } from '../models/tenant.model';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class PortalAnalyticsService {
  private http = inject(HttpClient);
  private baseUrl = environment.apiUrl;

  getDashboard(period: AnalyticsPeriod = '30d'): Observable<AnalyticsDashboard> {
    return this.http.get<AnalyticsDashboard>(`${this.baseUrl}/api/portal/analytics`, {
      params: { period },
    });
  }

  getSummary(period: AnalyticsPeriod = '30d'): Observable<AnalyticsSummary> {
    return this.http.get<AnalyticsSummary>(`${this.baseUrl}/api/portal/analytics/summary`, {
      params: { period },
    });
  }
}
