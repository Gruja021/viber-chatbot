import { routes } from './app.routes';
import { adminGuard } from './core/guards/admin.guard';
import { portalGuard } from './core/guards/portal.guard';

describe('App Routes', () => {
  it('should have a login route', () => {
    const loginRoute = routes.find(r => r.path === 'login');
    expect(loginRoute).toBeTruthy();
    expect(loginRoute!.loadComponent).toBeDefined();
  });

  it('should have a wildcard route', () => {
    const wildcard = routes.find(r => r.path === '**');
    expect(wildcard).toBeTruthy();
    expect(wildcard!.loadComponent).toBeDefined();
  });

  it('should have a protected admin route with adminGuard', () => {
    const adminRoute = routes.find(r => r.path === '' && r.children);
    expect(adminRoute).toBeTruthy();
    expect(adminRoute!.canActivate).toContain(adminGuard);
  });

  it('should have dashboard route as child of admin', () => {
    const parent = routes.find(r => r.path === '' && r.children);
    const dashboard = parent!.children!.find(r => r.path === 'dashboard');
    expect(dashboard).toBeTruthy();
    expect(dashboard!.loadComponent).toBeDefined();
  });

  it('should have tenants list route', () => {
    const parent = routes.find(r => r.path === '' && r.children);
    const tenants = parent!.children!.find(r => r.path === 'tenants');
    expect(tenants).toBeTruthy();
  });

  it('should have tenants/new route', () => {
    const parent = routes.find(r => r.path === '' && r.children);
    const newTenant = parent!.children!.find(r => r.path === 'tenants/new');
    expect(newTenant).toBeTruthy();
  });

  it('should have tenants/:id route', () => {
    const parent = routes.find(r => r.path === '' && r.children);
    const detail = parent!.children!.find(r => r.path === 'tenants/:id');
    expect(detail).toBeTruthy();
  });

  it('should have tenants/:id/agents route', () => {
    const parent = routes.find(r => r.path === '' && r.children);
    const agents = parent!.children!.find(r => r.path === 'tenants/:id/agents');
    expect(agents).toBeTruthy();
    expect(agents!.loadComponent).toBeDefined();
  });

  it('should have tenants/:id/users route', () => {
    const parent = routes.find(r => r.path === '' && r.children);
    const users = parent!.children!.find(r => r.path === 'tenants/:id/users');
    expect(users).toBeTruthy();
    expect(users!.loadComponent).toBeDefined();
  });

  it('should redirect empty path to dashboard', () => {
    const parent = routes.find(r => r.path === '' && r.children);
    const redirect = parent!.children!.find(r => r.path === '' && r.redirectTo === 'dashboard');
    expect(redirect).toBeTruthy();
    expect(redirect!.pathMatch).toBe('full');
  });

  // Portal routes
  it('should have portal route with portalGuard', () => {
    const portalRoute = routes.find(r => r.path === 'portal');
    expect(portalRoute).toBeTruthy();
    expect(portalRoute!.canActivate).toContain(portalGuard);
  });

  it('should have portal/dashboard route', () => {
    const portal = routes.find(r => r.path === 'portal');
    const dashboard = portal!.children!.find(r => r.path === 'dashboard');
    expect(dashboard).toBeTruthy();
    expect(dashboard!.loadComponent).toBeDefined();
  });

  it('should have portal/escalations route', () => {
    const portal = routes.find(r => r.path === 'portal');
    const escalations = portal!.children!.find(r => r.path === 'escalations');
    expect(escalations).toBeTruthy();
  });

  it('should have portal/knowledge-base route', () => {
    const portal = routes.find(r => r.path === 'portal');
    const kb = portal!.children!.find(r => r.path === 'knowledge-base');
    expect(kb).toBeTruthy();
  });

  it('should have portal/analytics route', () => {
    const portal = routes.find(r => r.path === 'portal');
    const analytics = portal!.children!.find(r => r.path === 'analytics');
    expect(analytics).toBeTruthy();
  });

  it('should redirect portal empty path to dashboard', () => {
    const portal = routes.find(r => r.path === 'portal');
    const redirect = portal!.children!.find(r => r.path === '' && r.redirectTo === 'dashboard');
    expect(redirect).toBeTruthy();
  });
});
