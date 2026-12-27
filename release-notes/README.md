# Public release notes

Do not bump package.json or package-lock.json versions. Every verified production deployment receives a unique Git tag and GitHub Release. The build version is calculated from the latest release tag; the existing package version is only the initial/local fallback.

For user-facing work, add one independently named file, e.g. `release-notes/123-faster-search.json`, in your own PR:

    {"type":"feature","summary":"Find saved items faster with improved search."}

Allowed types: feature, improvement, fix. Use a unique issue/feature-specific filename; keep summaries short and plain, without internal implementation details, sensitive information, links or identifiers. Do not edit or delete existing notes. Internal maintenance needs no note. Conventional commit/PR titles (`feat:`, `fix:`, `chore:`) determine the release impact; a feature note also yields a minor release. Use a breaking-change marker or `release!:` only with explicit owner approval, especially for v1 readiness. Every otherwise-unclassified production deployment gets a patch for unambiguous traceability.

The public roadmap is opt-in: only an open issue with the `public-roadmap` label AND an explicitly approved block is exported. Never publish the issue title, description, identifiers or links automatically.

    <!-- public-roadmap
    {"title":"Friends","summary":"Play directly with friends.","status":"planned"}
    -->

Status is planned or in-development. Public summaries must be owner-approved; no dates or promises. The roadmap refreshes on deployment and is empty until an item is approved. App content gets only the current candidate and up to 49 historical structured releases (older releases remain in GitHub). Re-running an already published commit reuses its version. If publication fails after deployment, rerun that workflow before starting a new release; do not manually move a tag.

Release metadata is generated in CI, never committed or fetched using GitHub credentials in browsers. The existing update flow still requires the user's explicit refresh.
