# Issue comment agent — NextHarbor

An owner comment on an enrolled issue triggers the OpenAI Codex GitHub Action immediately (not a timer). GitHub runner startup and analysis take time. Routine questions get a reply; actionable changes get a reviewable PR, never a direct merge/deploy. The bot's acknowledgement is updated with its result and run link. No ChatGPT thread memory, Drive, Projects, production credentials or account-management access is available to the API agent.

## One-time activation (repository owner)

1. Use a dedicated service-account API key for this repo, within the portfolio OpenAI API project, with appropriate model access. API charges are separate from a ChatGPT subscription; configure project usage alerts and rate limits. A project budget is an alert, not a guaranteed hard spending cap.
2. In repository Settings > Secrets and variables > Actions > Secrets, create repository secret `OPENAI_API_KEY`. Never paste the key into an issue, chat, PR or file.
3. Install the dedicated portfolio GitHub App on this repository with Contents and Pull requests read/write (Metadata read-only). Store its App ID in Actions variable `ISSUE_AGENT_APP_ID` and its PEM private key in Actions secret `ISSUE_AGENT_APP_PRIVATE_KEY`. Keep default workflow permissions restricted; the publisher mints a short-lived token scoped to the current repository with only Contents and Pull requests write access. Do not grant the App branch-protection bypass, administration or workflow write access. The built-in token still handles issue acknowledgments and read-only repository checks.
4. Set repository Actions variable `CODEX_ISSUE_AGENT_ENABLED=true`. Remove it or set it to `false` to pause execution. Disable the workflow and cancel active runs for an emergency stop.
5. After CI and owner rollout approval, comment on an enrolled issue to test. To explicitly replay an existing comment, run **Codex issue response** on main with the issue number and comment ID. Confirm the acknowledgment, eventual reply/PR, automatic PR CI, and owner acceptance.

## Enrollment and handling

- Enroll an issue only when the owner requests this automation for that issue: add the standalone HTML comment `<!-- codex-managed-issue -->` to its body. Enrollment starts paid runs on later owner comments. The marker is invisible in the rendered issue. An issue without it is not enrolled, whoever created it.
- No mention, slash command or additional tag is needed in an owner comment. Only `davidlwatsonjr` (ID 1317267), a newly created comment on an open enrolled issue, or an explicit owner replay on main qualifies. Do not enroll arbitrary contributors' issues.
- Every agent, whatever the platform, includes `<!-- codex-generated-comment -->` in every issue comment to prevent accidental re-invocation under the owner's identity. The Actions bot cannot trigger itself.
- Each eligible comment gets one bot record. Completed comments are never replayed. Failed/interrupted comments require an explicit manual dispatch or rerun of all workflow jobs (not only failed jobs). Pending comments serialize per issue. A stale base, overlapping open PR, protected file change or existing work-in-progress agent branch requires review/retry rather than overwriting work. For overlapping PRs, the bot reports the PR and its unapplied findings, keeps the record retryable, and does not push a branch.
- The model sees issue context and the repository. It runs with a workspace permission profile, restricted network, no persisted GitHub write credentials, and a separate OpenAI API proxy. A separate trusted publisher validates the patch and publishes a branch/PR. No generated code runs in that publisher. Only the trusted publisher receives the App key and short-lived installation token; the key is provided solely to the pinned token action. The model job receives no App credentials. It does not alter workflow files, agent policy, issue status/priority or project settings.
- Normal CI, PR review, explicit merge/deploy authorization and physical-device acceptance remain required. If private context or live verification is necessary, the agent asks for owner input instead of inventing it.
- If a PR fails to open, inspect the named `agents/issue-…-comment-…` branch before retry. Never force-push existing agent branches. New PRs created with the App token should start normal PR CI automatically; existing PRs created by the built-in token may still require approval. Missing/invalid App credentials prevent branch/PR publication (never fall back to the built-in token), but question-only responses remain possible. Delete unused branches after review.

## Verification

The portfolio rollout is tracked in davidlwatsonjr/arcade#68. Verify question-only and actionable responses, outsider/generated/duplicate suppression, no unauthorized merge/deploy, no secret disclosure and acceptable latency/cost. Leave the issue open until owner acceptance; do not trigger paid live runs during setup.
