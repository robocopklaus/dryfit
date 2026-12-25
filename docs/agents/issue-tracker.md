# Issue tracker: GitHub

Issues and specs for this repo live as GitHub issues. Use the `gh` CLI for all operations.

## Conventions

- **Create an issue**: `gh issue create --title "..." --body "..."`. Use a heredoc for multi-line bodies.
- **Ticket body**: shape a ticket from a grilling like #127: what to build, its decisions with their reasons, acceptance criteria, and out of scope split into what is ruled out and what is deferred, as **Follow-up work** says. Write each decision and acceptance criterion so that `CODING_STANDARDS.md`, which the review of its PR applies, agrees with it, and each criterion so that the PR's evidence can show it. The seams a `ready-for-agent` ticket's acceptance criteria name count as pre-agreed for `/tdd`.
  - **A draft that awaits confirmation** goes up at once as a comment on its issue that starts with `Draft, not confirmed:`, clear of anything from `local/`, and moves into the body, with the label, once it is confirmed: a session's own files go with it, as #339's draft had when its build began.
  - **A criterion about what a page shows** names the sample Room or part that shows it, and names the part's edges by the corners its sample file in `scripts/` gives it, such as an edge whose length shows on a wide screen and is hidden on a narrow one, and when none does, the ticket asks for one in the sample data.
  - **Something placed on a page** goes where each screen `pnpm screenshot` takes shows it, as `screens` in `scripts/screenshot.ts` sizes them.
  - **A search param**: name each state of the page in which a valid value means the default, such as `furnished=true` on a Storey without a Furnishing, and what the route then does there, as `CODING_STANDARDS.md` (UI and text) asks of a search param's default.
  - **A loosened criterion**: name the largest deviation it then accepts and the largest the definition in `docs/adr/0001-geometric-tolerance.md` allows; where the first is larger, such as a gap of 15 mm against 10 mm (#349), the ADR records it as an accepted exception.
  - **An existing function a decision names**: check that it does what the decision relies on, such as returning the sizes the ticket reads from it.
  - **A limit a decision accepts**: check that it is what the code will do, and give it a criterion: #289 accepted that another open tab follows a picked theme only once it loads or navigates, but the first version followed only on a load, which no criterion covered.
  - **A trial a decision rests on** runs the way the result will, such as on a freshly started server with several runs at once: #266's trial missed the pages a busy machine takes without their 3D view (#334).
  - **A list of the tests the change breaks**, where a ticket gives one, comes from a full `pnpm test` on its trial, sample data included: #345's trial left out the database, and its list missed `scripts/seed-furnishings.test.ts`.
  - **A file within 10 lines of `max-lines`**, on `main` or after the ticket's trial, that the ticket adds to: name what moves out of it and where to. #358's trial left `furnishing.ts` at 296 of 300, #331's Room page stood at 291 on `main`, and each build had to split its file unplanned.
- **Related tickets**: before grilling an idea that has no issue, list the titles of all open issues with `gh issue list --limit 200` and read each one it touches: a search for "release" and "deploy" missed #375, which publishes the image. Before grilling an issue, read the tickets it names and, for each criterion it touches, the ticket `docs/adr/0001-geometric-tolerance.md` cites with it, their Out of scope above all; a decision that lifts an Out-of-scope item says so and names its ticket.
- **Follow-up work**: when you file an issue that defers work without ruling it out, such as "the next ticket", file that work as its own issue too and reference it by number where the deferring issue mentions it.
- **A bug in a criterion**: list every issue `roomSchema` reports for its example Room, so a reader can tell whether the Room is valid apart from the bug.
- **Read an issue**: `gh issue view <number> --json number,title,body,labels,comments`.
- **List issues**: `gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'` with appropriate `--label` and `--state` filters.
- **Make an issue a sub-issue of a parent**: `gh issue create --parent <parent> ...`, or `gh issue edit <parent> --add-sub-issue <child>` afterwards (`gh` 2.94+). Older `gh`: `gh api --method POST repos/<owner>/<repo>/issues/<parent>/sub_issues -F sub_issue_id=<child-db-id>` (database id, as in **Blocking** below). Without sub-issues, put `Part of #<parent>` at the top of the child body.
- **Blocking**: GitHub's **native issue dependencies**, the canonical, UI-visible representation. Add an edge with `gh issue create --blocked-by <n>,<n> ...` or `gh issue edit <child> --add-blocked-by <blocker>` (`gh` 2.94+). Older `gh`: `gh api --method POST repos/<owner>/<repo>/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`, where `<blocker-db-id>` is the blocker's numeric **database id** (`gh api repos/<owner>/<repo>/issues/<n> --jq .id`, _not_ the `#number` or `node_id`). Where dependencies aren't available, fall back to a `Blocked by: #<n>, #<n>` line at the top of the child body. A ticket is unblocked when every blocker is closed.
- **Count open blockers**: `gh api repos/<owner>/<repo>/issues/<n> --jq .issue_dependencies_summary.blocked_by` (open blockers only; 0 means startable). `gh issue view <n> --json blockedBy` also lists closed blockers, so filter it: `--jq '[.blockedBy.nodes[] | select(.state == "OPEN")] | length'`.
- **Comment on an issue**: `gh issue comment <number> --body "..."`
- **Apply / remove labels**: `gh issue edit <number> --add-label "..."` / `--remove-label "..."`
- **Close**: post the explanation with `gh issue comment <number> --body "..."`, then `gh issue close <number>`. On an already-closed issue, `gh issue close --comment` drops the comment and still exits 0.
- **Close a spec**: the PR for a spec's last open sub-issue closes the spec too (`Closes #<ticket>`, `Closes #<spec>`).

Infer the repo from `git remote -v`; `gh` does this automatically when run inside a clone.

File issues only into the user's own repo. Never file into `mattpocock/skills` (the repo these skills come from) unless the user owns it. In a fork, `gh` can default to the upstream parent, so before the first `gh issue create` of a session, check the target with `gh repo view --json nameWithOwner` and confirm it with the user if it is not their repo.

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if this repo treats external PRs as feature requests; `/triage` reads this flag.)_

When set to `yes`, PRs run through the same labels and states as issues, using the `gh pr` equivalents:

- **Read a PR**: `gh pr view <number>`, then `gh pr view <number> --comments` (off a TTY, `--comments` prints only the comments, not the body), and `gh pr diff <number>` for the diff.
- **List external PRs for triage**: `gh api --paginate 'repos/{owner}/{repo}/pulls?state=open' --jq '.[] | select(.author_association | IN("OWNER","MEMBER","COLLABORATOR") | not) | {number, title, author: .user.login, author_association, labels: [.labels[].name]}'`.
- **Comment / label / close**: `gh pr comment`, `gh pr edit --add-label`/`--remove-label`, `gh pr close`.

GitHub shares one number space across issues and PRs, so a bare `#42` may be either: resolve with `gh pr view 42` and fall back to `gh issue view 42`.

## When a skill says "publish to the issue tracker"

Create a GitHub issue.

## When a skill says "fetch the relevant ticket"

Read it as in **Read an issue** above.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue with **child** issues as tickets.

- **Map**: a single issue labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body. `gh issue create --label wayfinder:map`.
- **Child ticket**: an issue linked to the map as a GitHub sub-issue (see **Make an issue a sub-issue of a parent**). Where sub-issues aren't enabled, add the child to a task list in the map body and put `Part of #<map>` at the top of the child body. Labels: `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`). Once claimed, the ticket is assigned to the driving dev.
- **Blocking**: see **Blocking** under Conventions.
- **Frontier query**: list the map's open sub-issues with no assignee and no open blocker, in map order; the first wins. `gh api --paginate repos/{owner}/{repo}/issues/<map>/sub_issues --jq '.[] | select(.state == "open" and (.assignees | length) == 0 and .issue_dependencies_summary.blocked_by == 0) | "#\(.number) \(.title)"'`. Without sub-issues, read the children from the map's task list instead, and drop any with an assignee or an open issue in its `Blocked by` line.
- **Claim**: `gh issue edit <n> --add-assignee @me`, the session's first write.
- **Resolve**: `gh issue comment <n> --body "<answer>"`, then `gh issue close <n>`, then append a context pointer (gist + link) to the map's Decisions-so-far.
