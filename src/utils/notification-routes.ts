const AQUARIUM_ID = /^[A-Za-z0-9_-]{1,128}$/;

/** Web page ids (notification link.page) -> app screens. Falls back to the tank, then the inbox. */
export function routeForPage(page: string, aquariumId?: unknown): string {
  const tank = typeof aquariumId === 'string' && AQUARIUM_ID.test(aquariumId) ? `/tank/${aquariumId}` : null;
  switch (page) {
    case 'alerts': return '/alerts';
    case 'team': return '/team';
    case 'settings': return '/settings';
    case 'reports': return tank ? `${tank}/reports` : '/inbox';
    // Maintenance, profile/thresholds and automation all live on the tank dashboard.
    case 'aquariums':
    case 'automation': return tank ?? '/dashboard';
    default: return tank ?? '/inbox';
  }
}
