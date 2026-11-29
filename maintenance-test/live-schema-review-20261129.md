# Supabase read-only review — 29/11/2026
Project: lich-bao-giang. No production SQL writes, auth changes, migrations, or maintenance toggles performed.
## Confirmed
- Project ACTIVE_HEALTHY; no development database branch returned.
- Active owner: 1; uploader: 1; user: 58. Server is_owner(uuid) checks role, active flag and expiry in profiles. No personal account identifiers retained.
- Read-only SQL simulation of proposed access predicate (not enabled OR is_owner(id)): OFF 60 pass; ON 1 owner passes, 59 other accounts denied. This is not an end-to-end permission test.
- 19 public tables, all RLS-enabled; no public views returned in catalog scan. 18 business tables plus public site branding.
- 68 public functions; 65 SECURITY DEFINER callable by authenticated role according to catalog grants (includes internal helpers, not all necessarily exposed RPC). RLS alone does not cover them.
- Storage TKB private bucket has scoped policies; branding public read.
- Edge Functions admin-users v7 and google-sheets-owner v6 source reviewed: both verify token with auth.getUser and require active non-expired owner before privileged actions. No changes to them. End-to-end tests still required.
- Existing authenticator role rolconfig did not show a pre-request hook; need verify all configuration sources on staging before installing.
## Candidate additions
maintenance-enforcement.draft.sql is a staging-only candidate: REST pre-request gate + restrictive RLS for listed tables and TKB storage. It preserves original policies and existing owner-only Edge checks. Status RPC intended for frontend before profile access; no frontend integration yet.
Docs: https://supabase.com/docs/guides/api/securing-your-api
## Remaining release blockers
1. Prepare isolated staging database (no live users or TKB; check cost before creating paid branch). Apply and test candidates there; check migration history/schema parity.
2. Review GraphQL/Realtime/direct function paths and any external Apps Script route; confirm no bypass. Verify pre-request path/method and role on actual requests. Ensure restrictive RLS applies without recursion. Verify old signed URLs and browser cached data limitations.
3. Integrate early auth gate (before LBGAuth ready) and owner button with verified status RPC, confirmation, polling/visibility checks, safe failure/retry and no clearing local data.
4. Test owner and non-owner sessions including existing open tabs, direct REST/RPC/Storage, Edge functions, password-change, logout, rollback, #114 performance and GA/TKB regression. Only then request release.
5. Do not merge #115 or apply these SQL drafts on production yet. Default OFF. No claim of complete protection until verified.
