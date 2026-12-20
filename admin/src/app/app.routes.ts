import { Routes } from '@angular/router';
import { adminGuard } from './core/guards/admin.guard';
import { portalGuard } from './core/guards/portal.guard';

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./pages/login/login.component').then(m => m.LoginComponent) },
  { path: 'forgot-password', loadComponent: () => import('./pages/forgot-password/forgot-password.component').then(m => m.ForgotPasswordComponent) },
  { path: 'reset-password', loadComponent: () => import('./pages/reset-password/reset-password.component').then(m => m.ResetPasswordComponent) },
  // Admin routes
  {
    path: '',
    canActivate: [adminGuard],
    children: [
      { path: 'dashboard', loadComponent: () => import('./pages/dashboard/dashboard.component').then(m => m.DashboardComponent) },
      { path: 'tenants', loadComponent: () => import('./pages/tenants/tenant-list.component').then(m => m.TenantListComponent) },
      { path: 'tenants/new', loadComponent: () => import('./pages/tenants/tenant-form.component').then(m => m.TenantFormComponent) },
      { path: 'tenants/:id/edit', loadComponent: () => import('./pages/tenants/tenant-form.component').then(m => m.TenantFormComponent) },
      { path: 'tenants/:id/agents', loadComponent: () => import('./pages/tenants/tenant-agents.component').then(m => m.TenantAgentsComponent) },
      { path: 'tenants/:id/connectors', loadComponent: () => import('./pages/tenants/tenant-connectors.component').then(m => m.TenantConnectorsComponent) },
      { path: 'tenants/:id/escalations', loadComponent: () => import('./pages/tenants/tenant-escalations.component').then(m => m.TenantEscalationsComponent) },
      { path: 'tenants/:id/knowledge-base', loadComponent: () => import('./pages/tenants/tenant-knowledge-base.component').then(m => m.TenantKnowledgeBaseComponent) },
      { path: 'tenants/:id/analytics', loadComponent: () => import('./pages/tenants/tenant-analytics.component').then(m => m.TenantAnalyticsComponent) },
      { path: 'tenants/:id/users', loadComponent: () => import('./pages/tenants/tenant-users.component').then(m => m.TenantUsersComponent) },
      { path: 'tenants/:id', loadComponent: () => import('./pages/tenants/tenant-detail.component').then(m => m.TenantDetailComponent) },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
    ],
  },
  // Portal routes
  {
    path: 'portal',
    canActivate: [portalGuard],
    children: [
      { path: 'dashboard', loadComponent: () => import('./pages/portal/portal-dashboard.component').then(m => m.PortalDashboardComponent) },
      { path: 'escalations', loadComponent: () => import('./pages/portal/portal-escalations.component').then(m => m.PortalEscalationsComponent) },
      { path: 'knowledge-base', loadComponent: () => import('./pages/portal/portal-knowledge-base.component').then(m => m.PortalKnowledgeBaseComponent) },
      { path: 'analytics', loadComponent: () => import('./pages/portal/portal-analytics.component').then(m => m.PortalAnalyticsComponent) },
      { path: 'change-password', loadComponent: () => import('./pages/portal/portal-change-password.component').then(m => m.PortalChangePasswordComponent) },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
    ],
  },
  { path: '**', loadComponent: () => import('./pages/not-found/not-found.component').then(m => m.NotFoundComponent) },
];
