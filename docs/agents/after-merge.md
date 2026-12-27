# After a merge

The user merges; the session that opened the PR notices it and cleans up unasked.

## Notice the merge

Once the PR's CI is green and reported, run this in the background, with the PR's number and URL. It ends when the PR is merged or closed, and looks again each hour, as the listener misses what happens while it is not attached:

```sh
until [ "$(gh pr view <number> --json state --jq .state)" != OPEN ]; do
  gh event listen --resource <url> --event com.github.pull_request.state.changed.v1 --timeout 1h || [ $? = 8 ] || exit 1
done
```

When it fails, say so in the report: the user then says when the PR is merged. When the user says so first, stop it. After either, start below; a PR closed without a merge keeps its branch and worktree until the user decides.

## Clean up

1. **Check that nothing is lost**: `gh pr view <number> --json state,headRefOid` says `MERGED` and names the commit `git rev-parse HEAD` prints, and `git status --short` prints nothing.
2. **Stop what the session started**, such as a server or Docker, and delete its temporary files.
3. **Leave the worktree** with `ExitWorktree`, `action: "remove"` and `discard_changes: true`: a squash merge leaves the branch's own commits off `main`, so without it the tool refuses. It deletes the branch the worktree was made with, not another one made in it.
4. **Update the main checkout**, only now, as git commands on it are refused while the session is in a worktree: `git pull --ff-only`, then `git branch -D` for each other branch the session merged.
5. **Wait for the CI run on `main`**, which publishes the commit's image and updates the draft release, and check each acceptance criterion the PR left to the merge.
6. **Report** how the run and each of these criteria ended, and what is left, such as a branch that is not merged.
