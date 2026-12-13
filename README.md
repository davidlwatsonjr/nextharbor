# NextHarbor

A browser-local workspace built around David Allen’s Getting Things Done method.

- **Capture** thoughts and commitments in an inbox.
- **Clarify** each item into a concrete next action, a project outcome, a delegated commitment, a date-specific commitment, a deferred idea, reference, or trash. Record a two-minute action as done from the same dialog.
- **Organize** actions by context, time, and energy. Link actions to projects and see which projects are missing an actionable reminder.
- **Reflect** with a weekly review checklist that remembers your progress.
- **Engage** by filtering your Next Actions by current context, available time, and energy.

The app stores a versioned workspace in IndexedDB. Changes are transactional. There are no accounts, servers, external assets, or synchronization between devices in this version. Export and import JSON under **Data & backups**. Imports replace the workspace after confirmation. Moving to another domain, port, or browser gives you a separate workspace. Offline use on a hosted origin starts after a successful first load and service-worker activation.

## Everyday workflow

- Use **Capture** on any view to add to Inbox. From another list, the composer keeps that list and its filters in place and stays open for another entry.
- Open Inbox or Next Actions items to edit their notes and other details. Use **Undo** for the most recent completion. It remains available until dismissed or replaced, and the Completed list also supports recovery.
- Choose **Process Inbox** to clarify items in capture order. File, complete, or discard each item to advance. Close the editor to pause and reopen the flow when ready.

The next usability checkpoint is a mobile trial of those flows. Compare taps and time for capturing across views, entering several items, and completing then undoing an action. Consider a Focus filter only if the Next Actions list still feels crowded after the trial. Keep GTD categories and real calendar commitments intact.

## Next on the roadmap

Optional accounts and cross-device workspace sync come before the Focus experiment. Follow [Arcade’s cloud save pattern](https://github.com/davidlwatsonjr/arcade/blob/e948599723d3adf9bea1bdfd35a0e84f806b82b0/README.md#optional-cloud-saves) for guest use, Google sign-in, and automatic sync. Add Firebase email magic links as a second sign-in method. Ship both methods with sync so users can resume the same GTD workspace on another device.

1. **Set up independent infrastructure and validate sign-in.** Confirm cost and quotas, then validate Google sign-in, email magic links, account linking, and the callback in mobile Chrome and the installed PWA.
2. **Sync the complete GTD workspace.** Preserve IndexedDB and JSON backups. Use the dedicated API and Firestore for optional guest import, offline retries, and conflict recovery.
3. **Pilot cross-device handoff.** Test phone-to-desktop continuity, project links, review progress, offline edits, deletions, and account isolation before enabling sign-in and sync more broadly.
4. **Evaluate the Focus experiment.** Build a small pin and filter only if the mobile usability trial shows Next Actions still feels crowded.

**API code will live in `server/` in this repository.** Client and API contract changes can be tested together. Use a dedicated GitHub Actions workflow for the API build, tests, and Cloud Run deployment. The frontend continues to deploy to GitHub Pages.

**Backend independence is required.** NextHarbor owns its Firebase/Google Cloud project and user pool, API, database and backups, IAM and service accounts, secrets, registry, and deployment workflows and credentials. It must build, deploy, run, and recover independently of Arcade. Verify that Arcade tokens and cross-project service identities have no access. A common billing account is acceptable for invoicing. Track usage under the NextHarbor project and defer portfolio SSO unless a cost comparison shows substantial immediate savings or a later product case supports it.

The [usability roadmap and project handoff](https://docs.google.com/document/d/1BbgreiahzPCQ_PKPNTUuvnlKO9f4bwd7zHZDYy-SskA) has the implementation order, open decisions, and release criteria.

## Install NextHarbor

Open [NextHarbor](https://nextharbor.davidlwatsonjr.com/) while online.

- **Chrome on Android:** Open Chrome’s menu and choose **Add to home screen → Install**.
- **Safari on iPhone or iPad:** Open **Share → Add to Home Screen**.
- **Desktop Chrome or Edge:** Use the install icon in the address bar or the browser’s install menu.

NextHarbor opens in a standalone window. Once the service worker has finished caching the app, you can open it and use your locally stored workspace offline.

## Run locally

Node 22 or newer.

```sh
npm ci
npm test
npm run build
npm run verify:offline
npm run preview
```

Open the loopback URL printed by Vite. For fast frontend edits without the offline behavior, run `npx vite`.

## GitHub Pages

Create the empty repository `davidlwatsonjr/nextharbor`. If importing the release bundle, clone it and point the checkout at your repository.

```sh
git clone -b main nextharbor.bundle nextharbor
cd nextharbor
git remote set-url origin https://github.com/davidlwatsonjr/nextharbor.git
git push -u origin main
```

In **Settings → Pages**, select **GitHub Actions** as the source and run **Deploy NextHarbor** manually if the initial push preceded the Pages setup. The workflow tests, builds, checks the offline assets, and deploys `dist/` on pushes to `main` or manual runs from `main`. Pull requests run the build and tests.

The relative build paths support both `davidlwatsonjr.github.io/nextharbor/` and a custom domain. To use the proposed `nextharbor.davidlwatsonjr.com`, add a DNS CNAME pointing to `davidlwatsonjr.github.io`, configure the custom domain in Pages settings, then enable HTTPS. The checked-in CNAME documents the intended domain. GitHub Actions publishing still requires configuring it in Pages settings.

## Code layout

- `src/gtd.ts` owns the workspace model, rules, and backup format.
- `src/storage.ts` owns IndexedDB persistence. It provides the boundary for a future account-backed store.
- `src/App.tsx` and `src/Editor.tsx` render the lists, review, and clarification flow.
- `server/` contains the initial workspace API.
- `scripts/` generates and verifies the production precache.

This is an independent implementation. The initial scope covers the core workflow. Horizons of Focus, the Natural Planning Model, and calendar integration are outside the initial scope.

The initial workspace API is in [server/](server/README.md), with the local test, cloud setup, and two-device pilot checklist. Authentication and sync are pending in the PWA.
