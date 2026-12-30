# Issue tracker: GitHub

## Conventions

- **Read an issue**: `gh issue view <number> --json number,title,body,labels,assignees,comments`. The seams a `ready-for-agent` ticket's acceptance criteria name count as pre-agreed for `/tdd`.
- **Claim an issue** before you triage, grill, draft or build it: read its assignees first. If it has none, run `gh issue edit <number> --add-assignee @me`. If it has one that neither you nor the agent that launched you added, ask the user before you go on: all sessions share the user's account, so it may be another session at work, as when #422's draft changed while a second session checked it. Keep the claim while you wait for the user, and release it with `--remove-assignee @me` when you end work on an open issue without a PR, such as once it is labelled.
- **Make an issue a sub-issue of a parent**: `gh issue create --parent <parent> ...`, or `gh issue edit <parent> --add-sub-issue <child>` afterwards.
- **Blocking**: GitHub's **native issue dependencies**, the canonical, UI-visible representation. Add an edge with `gh issue create --blocked-by <n>,<n> ...` or `gh issue edit <child> --add-blocked-by <blocker>`. A ticket is unblocked when every blocker is closed.
- **Count open blockers**: `gh api repos/<owner>/<repo>/issues/<n> --jq .issue_dependencies_summary.blocked_by` (open blockers only; 0 means startable). `gh issue view <n> --json blockedBy` lists closed blockers too.
- **Take back what must not be public**, such as a figure measured on a developer's own Home: delete the comment with `gh api --method DELETE repos/<owner>/<repo>/issues/comments/<id>`, `<id>` being the number after `#issuecomment-` in its `url`, post it anew without the figure and tell the user, as GitHub shows every reader what an edited comment said before. A body has no such command: edit it and ask the user to delete the revision that held the figure from its edit history.
- **Close**: post the explanation with `gh issue comment <number> --body "..."`, then `gh issue close <number>`. On an already-closed issue, `gh issue close --comment` drops the comment and still exits 0.
- **Close a spec**: the PR for a spec's last open sub-issue closes the spec too (`Closes #<ticket>`, `Closes #<spec>`).

File issues only into the user's own repo, never into `mattpocock/skills`, the repo these skills come from.

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if this repo treats external PRs as feature requests; `/triage` reads this flag.)_ A PR is external when its `author_association` is none of `OWNER`, `MEMBER` and `COLLABORATOR`.

GitHub shares one number space across issues and PRs, so a bare `#42` may be either: resolve with `gh pr view 42` and fall back to `gh issue view 42`.

## When a skill says "publish to the issue tracker"

Create a GitHub issue.

## When a skill says "fetch the relevant ticket"

Read it as in **Read an issue** above.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue with **child** issues as tickets.

- **Map**: a single issue labelled `wayfinder:map`.
- **Child ticket**: an issue linked to the map as a GitHub sub-issue (see **Make an issue a sub-issue of a parent**). Labels: `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`).
- **Blocking**: see **Blocking** under Conventions.
- **Frontier query**: list the map's open sub-issues with no assignee and no open blocker, in map order; the first wins. `gh api --paginate repos/{owner}/{repo}/issues/<map>/sub_issues --jq '.[] | select(.state == "open" and (.assignees | length) == 0 and .issue_dependencies_summary.blocked_by == 0) | "#\(.number) \(.title)"'`.
- **Claim**: see **Claim an issue** under Conventions; it is the session's first write.
