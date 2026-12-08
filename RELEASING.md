# Releasing Flow: test first, then the real site

Two sites, so a change is tried where nothing real can be hurt:

| | Address | Repo | Real data? |
|---|---|---|---|
| **Real site** | https://zzllchen.github.io/wfc-claim-builder/ | `zzllchen/wfc-claim-builder` (`main`) | Yes: colleagues' claims, the real accountant inbox, Google login |
| **Test site** | https://yawzzie.github.io/wfc-claim-builder-test/ | `yawzzie/wfc-claim-builder-test` | **No.** Real inbox, Google login and company Claude connection are switched off. A TEST banner shows the branch and commit. |

The test site is a different web address, so it has its own browser storage and can never touch unfinished claims on the real site.

## One time

```
git remote add test https://github.com/yawzzie/wfc-claim-builder-test.git
```

## For every change

1. Get the newest: `git checkout main`, then `git pull`.
2. Make a branch: `git switch -c my-change`.
3. Edit. Raise the `?v=` numbers of every changed file in `index.html` (see CONTRIBUTING.md). Run the tests: `node tests/<name>.test.js`.
4. Commit.
5. **Put it on the test site:**
   ```
   git push test my-change
   gh workflow run deploy-test.yml --repo yawzzie/wfc-claim-builder-test -f ref=my-change
   ```
   It runs every test first (if one fails, nothing is published), then publishes. After about a minute the banner at the top of the test site shows `my-change` and the commit.
6. **Try it** on a computer and on a phone (375 px wide). Use the TEST app, never the real one.
7. **Only when you are happy,** send the same commit to the real repo as a pull request:
   ```
   git push origin my-change
   gh pr create --repo zzllchen/wfc-claim-builder
   ```
   The tests run again on the pull request. Merge it when it is approved. The real site updates within about a minute.
8. Open the real site and check the change.

## If something is wrong on the real site

Undo it: on the merged pull request press **Revert**, merge the new pull request. Or `git revert <commit>` and push. The real site returns to the earlier version within about a minute.

## What the test site cannot check

- Google or Microsoft sign-in (they only allow the real address).
- Sending a claim to the real accountant dashboard, and the company Claude connection. Both are off on the test site on purpose.

Try those with the local demo (`wfc-claims-dashboard`, `Start Demo.bat`), or carefully on the real site after the merge.

## Settings that make this safe (owner)

On `zzllchen/wfc-claim-builder`, Settings > Branches, add a rule for `main`: **require a pull request** and **require the Tests check to pass**. Then nothing reaches the real site without going through a pull request.
