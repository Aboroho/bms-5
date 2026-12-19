export interface AuthenticatedSite { siteId: string; active: boolean; scopes: ReadonlySet<string> }
export function assertSiteAccess(site: AuthenticatedSite | null, requiredScope: string): asserts site is AuthenticatedSite {
  if (!site || !site.active) throw new Error("UNAUTHORIZED_SITE: The Ecommerce API credential is invalid or its site is inactive.");
  if (!site.scopes.has(requiredScope)) throw new Error("FORBIDDEN_SCOPE: The Ecommerce API credential lacks the required scope.");
}
