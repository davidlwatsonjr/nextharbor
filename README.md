# NextHarbor

A local-first workspace built around David Allen’s Getting Things Done method.

- **Capture** thoughts and commitments in an inbox.
- **Clarify** each item into a concrete next action, a project outcome, a delegated commitment, a date-specific commitment, a deferred idea, reference, or trash. Record a two-minute action as done from the same dialog.
- **Organize** actions by context, time, and energy. Link actions to projects and see which projects are missing an actionable reminder.
- **Reflect** with a weekly review checklist that remembers your progress.
- **Engage** by filtering your Next Actions by current context, available time, and energy.

The app stores a versioned workspace in IndexedDB. Changes are transactional. Guest use works locally. Sign in on the production app to sync a separate account workspace across devices. Export and import JSON under **Data & backups**. Imports replace the workspace after confirmation. Moving to another domain, port, or browser gives you a separate workspace. Offline use on a hosted origin starts after a successful first load and service-worker activation.

## Privacy

Read the public [Privacy Policy](https://nextharbor.davidlwatsonjr.com/privacy/) from the app footer or account panel. Its serif heading, blue palette, app icon and saved/system appearance match the workspace. It describes local and cloud storage, sign-in, sync, export, retention, and request-based account deletion. Google Tasks and Calendar are not connected. Update the policy and applicable Google OAuth configuration when data practices change.

## Everyday workflow

- Use **Capture** on any view to add to Inbox. From another list, the composer keeps that list and its filters in place and stays open for another entry.
- Open Inbox or Next Actions items to edit their notes and other details. Use **Undo** for the most recent completion. It remains available until dismissed or replaced, and the Completed list also supports recovery.
- Choose **Process Inbox** to clarify items in capture order. File, complete, or discard each item to advance. Close the editor to pause and reopen the flow when ready.

The next usability checkpoint is a mobile trial of those flows. Compare taps and time for capturing across views, entering several items, and completing then undoing an action. Consider a Focus filter only if the Next Actions list still feels crowded after the trial. Keep GTD categories and real calendar commitments intact.

## Next on the roadmap

Google sign-in and cross-device sync are live and tested by the owner. Email-link sign-in is available under **Sign In**, with live verification pending. Saves start syncing immediately. Visible devices check for incoming changes every two seconds. See the [pilot checklist and sync contract](server/README.md).

1. **Finish the cross-device pilot.** Verify email links and provider linking, guest import, offline recovery, conflict handling, and account isolation. Review Cloud Run and Firestore usage before expanding access.
2. **Evaluate the Focus experiment.** Build a small pin and filter only if the mobile usability trial shows Next Actions still feels crowded.

**Add self-service account deletion.** Provide an authenticated, explicitly confirmed Delete account action in the Account panel, with optional backup export. Remove the NextHarbor account and cloud workspace, clear its local cache and queued writes, and prevent stale sessions from restoring deleted data. Preserve guest and other account workspaces. Verify the deletion flow and update the privacy policy and help at release; until then, the email request process remains available.

**API code lives in `server/`.** Client and API contract changes can be tested together. Use a dedicated GitHub Actions workflow for the API build, tests, and Cloud Run deployment. The frontend continues to deploy to GitHub Pages.

**Backend independence is required.** NextHarbor owns its Firebase/Google Cloud project and user pool, API, database and backups, IAM and service accounts, secrets, registry, and deployment workflows and credentials. It must build, deploy, run, and recover independently of Arcade. Verify that Arcade tokens and cross-project service identities have no access. A common billing account is acceptable for invoicing. Track usage under the NextHarbor project and defer portfolio SSO unless a cost comparison shows substantial immediate savings or a later product case supports it.

The [usability roadmap and project handoff](https://docs.google.com/document/d/1BbgreiahzPCQ_PKPNTUuvnlKO9f4bwd7zHZDYy-SskA) has the implementation order, open decisions, and release criteria.

## Integration ideas

Google Tasks and Google Calendar are in ideation and still under discussion.

- **Google Tasks.** Consider a read-only, on-demand import from a chosen list into Inbox. Deduplicate by list and task IDs so items can be clarified in NextHarbor without repeat imports. The Tasks API exposes dates but omits scheduled times.
- **Google Calendar.** Consider a read-only agenda in Weekly Review or a free/busy view for planning. A later opt-in action could schedule a Next Action on a dedicated calendar. Event attendance and task completion would remain independent.
- **Access.** Each integration would need separate Google OAuth consent with limited scopes. Background sync would also need server-side token storage and a disconnect flow. Two-way sync is a separate design decision.

The header shows icons and labels above 810 CSS pixels. At 810 and below, navigation, Settings, and Sign In or Profile use labeled icon buttons for assistive technology. Capture keeps its visible label.

## Install NextHarbor

Open [NextHarbor](https://nextharbor.davidlwatsonjr.com/) while online.

- **Chrome on Android:** Open Chrome’s menu and choose **Add to home screen → Install**.
- **Safari on iPhone or iPad:** Open **Share → Add to Home Screen**.
- **Desktop Chrome or Edge:** Use the install icon in the address bar or the browser’s install menu.

NextHarbor opens in a standalone window. Once the service worker has finished caching the app, you can open it and use your locally stored workspace offline.

## Run locally

Node.js 24 (matches CI; the API container retains Node 22).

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

In **Settings → Pages**, select **GitHub Actions** as the source and run **Deploy NextHarbor** manually if the initial push preceded the Pages setup. The workflow tests, builds, checks the offline assets, and deploys `dist/` on pushes to `main` or manual runs from `main`. Pushes that change only docs, tests, the API or non-deploy workflows do not deploy. Pull requests run the build and tests.

Unknown paths use the branded static `public/404.html` with an HTTP 404 status, a home link and no search indexing. Release tests exercise nested missing URLs without JavaScript and check keyboard access and accessibility.

The relative build paths support both `davidlwatsonjr.github.io/nextharbor/` and a custom domain. To use the proposed `nextharbor.davidlwatsonjr.com`, add a DNS CNAME pointing to `davidlwatsonjr.github.io`, configure the custom domain in Pages settings, then enable HTTPS. The checked-in CNAME documents the intended domain. GitHub Actions publishing still requires configuring it in Pages settings.

## Code layout

- `src/gtd.ts` owns the workspace model, rules, and backup format.
- `src/storage.ts` owns IndexedDB persistence for guest and account workspaces.
- `src/App.tsx` and `src/Editor.tsx` render the lists, review, and clarification flow.
- `src/Account.tsx` and `src/cloud.ts` handle sign-in and browser sync.
- `server/` contains the initial workspace API.
- `scripts/` generates and verifies the production precache.

This is an independent implementation. The initial scope covers the core workflow. Horizons of Focus, the Natural Planning Model, and calendar integration are outside the initial scope.

## Release identity and updates

The footer shows the automatically calculated semantic app version (Git release tags are authoritative) and the running build identifier (short Git commit SHA in CI). The published `version.json` identifies the latest build; compare it with the footer to check for a stale tab. Foreground tabs check for updates every minute and on focus/reconnect. A nonmodal notice offers Update now or Later; updates never reload automatically. Existing offline data is retained. Run `npm run test:release` against a fresh production build to verify the real service-worker update flow. See [AGENTS.md](AGENTS.md) for release policy.

### Visual regression evidence

After the normal build, run `npm run test:visual` (Chromium installed). Signed-out synthetic settings, clarification and action-filter screens cover 320/768/1280 CSS pixels in light and dark. Native select sizing, keyboard selection, focus restoration and reflow are checked; native OS picker rendering remains physical-device acceptance. CI compares matched screenshots against the PR base or previous main revision and uploads `visual-evidence` (candidate, base and advisory highlighted pixel differences). The build identity footer is masked; no production data or network calls are used. Existing axe, PWA and release gates remain mandatory.

Release automation, user-facing notes and the curated public roadmap: see [release-notes/README.md](release-notes/README.md).
