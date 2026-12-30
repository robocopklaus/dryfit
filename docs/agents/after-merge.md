# After a merge

## Notice the merge

Run this in the background, with the PR's number and URL. It ends once the PR is merged or closed and prints which. It looks again each hour, as the listener misses what happens while it is not attached, and a minute after a failure, such as without a network:

```sh
until gh pr view <number> --json state --jq .state | grep -xE 'MERGED|CLOSED'; do
  gh event listen --resource <url> --event com.github.pull_request.state.changed.v1 --timeout 1h || sleep 60
done
```

When the user says first that the PR is merged, stop it. A PR closed without a merge keeps its branch and worktree until the user decides.

## Clean up

1. **Check that nothing is lost**, for the PR of each branch the session made: `gh pr view <number> --json state,baseRefName` says `MERGED` into `main`, `git fetch origin pull/<number>/head && git merge-base --is-ancestor <branch> FETCH_HEAD` succeeds, so the PR held each commit, and `git status --short` prints nothing. Otherwise stop and report what differs.
2. **Stop what only this session uses**, such as a server it started, and delete its temporary files. Postgres and Docker serve other agents too.
3. **Leave the worktree** with `ExitWorktree`, `action: "remove"` and `discard_changes: true`: a squash merge leaves the branch's own commits off `main`, so without it the tool refuses. It deletes the branch the worktree was made with, not another one made in it.
4. **Update the main checkout**, only now, as git commands on it are refused while the session is in a worktree: `git pull --ff-only`, then `git branch -D` for each other branch step 1 checked.
5. **Remove the prototype's worktree**, where the closed ticket links a `prototype/` branch that `git worktree list` shows one for. Once `git ls-remote origin prototype/<name>` gives the commit it is at and `lsof -d cwd | grep <worktree>` shows no process in it, run `git worktree unlock <worktree>` if it is locked, as its session leaves it, then `git worktree remove <worktree>`, which refuses one with changes, and `git branch -D prototype/<name>`. Otherwise leave it and report why. The branch stays on GitHub, for the ticket's link.
6. **Wait for the CI run of the merge commit on `main`**, which publishes the commit's image and updates the draft release, and check each acceptance criterion the PR left to the merge.
7. **Report** how the run and each of these criteria ended, and what is left, such as a branch that is not merged.
