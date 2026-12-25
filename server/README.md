# NextHarbor workspace API

The server implements an authenticated workspace endpoint. The production PWA exposes Google and email-link sign-in from the header on the NextHarbor custom domain. Guest workspaces stay local. Account workspaces have a separate device cache and sync after local saves, check for changes every two seconds while visible, and check when the app regains focus or reconnects. When both copies changed, choose which workspace to keep. Export the device copy under Data & backups before replacing it if you want to retain it.

## Local verification

Run `npm ci --prefix server` and `npm test --prefix server` from the repo root with Node 22 or newer. Build a container with `docker build -f server/Dockerfile .`. The test uses an in-memory store and injected token verifier. Cloud Run and real Firebase tokens require the dedicated project.

## Cloud setup

- Confirm a dedicated NextHarbor Firebase/Google Cloud project, billing and Firestore Native database. Keep all identities and resources separate from Arcade.
- Register a Firebase web app, authorize the NextHarbor domain, enable Google and plan passwordless email-link enablement and quota. The browser integration will use this web app configuration.
- Configure GitHub Workload Identity Federation restricted to this repository and main. Configure Cloud Run source-deploy permissions, the Cloud Build identity, and permission for the deploy identity to act as the dedicated runtime service account. Give the runtime identity Firestore data access and Firebase user lookup for revoked-token checks. Keep browser access to Firestore denied.
- Set repository variables `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_DEPLOY_SERVICE_ACCOUNT`, and `GCP_RUNTIME_SERVICE_ACCOUNT`. Run the NextHarbor API workflow from `main` to deploy into `davidlwatsonjr-nextharbor` in `us-east1`. The workflow checks that an unauthenticated workspace request returns HTTP 401.
- Consider a Firestore single-field index exemption for `nextharborWorkspaces.workspaceJson`. The API retrieves documents by identity and never queries that field.

## Sync contract

`GET /v1/workspace` returns `{ revision, workspace }`. Revision zero represents an empty account. `PUT /v1/workspace` accepts that same shape and writes only against the current revision. A stale write returns HTTP 409 and the current server copy. Identical retries return success. A write is limited to 768 KiB and uses the existing version-1 backup format. The server derives ownership from the verified token. It applies whole-workspace concurrency checks so linked changes and deletions are atomic. The client must reconcile independent changes against its last synced copy or retain both copies for the user, then retry against the new revision. Keep oversized or unresolved local work exportable.

## Planned account deletion

Self-service account deletion is planned, not yet available. Design an authenticated, online deletion operation scoped to the verified NextHarbor identity, with recent authentication, clear confirmation, and optional backup export in the client. Remove the active workspace and Firebase identity, revoke access, and make partial failures and retries safe without granting access to other accounts. Prevent stale sessions and queued offline writes from recreating deleted data. Clear the deleted account’s device cache and pending writes without affecting guest or other account workspaces. Document backup/log retention, use only necessary runtime permissions, and verify both sign-in providers, isolation, stale sessions, retry/failure handling, and the mobile/PWA flow before updating the public privacy policy. The existing email request process remains available until release.

## Pilot checklist

The owner tested Google sign-in and routine cross-device sync in production, and reported a noticeable improvement after the two-second polling update. The latest [Pages deployment](https://github.com/davidlwatsonjr/nextharbor/actions/runs/49711500201) passed. Email-link sign-in and the detailed scenarios below still need live verification. Visible polling makes up to 30 checks per minute per open visible client, plus save and reconnect checks. Review actual Cloud Run and Firestore usage before widening the pilot.

- [ ] On a phone, confirm guest use and offline capture. Sign in and explicitly copy a guest workspace into a new account.
- [ ] On a clean desktop profile, open the same workspace. Verify project links, completed and trashed items, and Weekly Review.
- [ ] Open a magic link on a different device and confirm the original email. Verify linked Google and email sign-in open the same workspace. Try expired links and installed Android PWA callbacks.
- [ ] Capture offline and reconnect. Confirm the item syncs once. Edit the same item on both devices, then test a deletion against a stale edit. Retain both versions on conflict.
- [ ] Sign out with pending edits and switch accounts. Check guest isolation and verify the API rejects a token issued for Arcade.
