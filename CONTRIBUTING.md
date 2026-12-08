# Working on Flow (claims, leave, name card scanner)

Read this first, and give it to your AI coding assistant if you use one. You can change any part of this site.

**This site is live.** Whatever you push to `main` is on colleagues' phones within about a minute, with no review step. Test before you push.

Try changes on the test site first: see RELEASING.md.

## How to work

1. First time: `git clone https://github.com/zzllchen/wfc-claim-builder.git`
2. Every time, before you edit, get the newest version (the owner changes the site often): `git checkout main`, then `git pull`
3. Try your change locally: from the repo folder run `python -m http.server 8080` and open `http://localhost:8080/`
4. Run the tests (PowerShell): `Get-ChildItem tests\*.test.js | ForEach-Object { node $_.FullName }`. Push only when they all pass.
5. Commit, `git pull --rebase`, `git push`. Then open the live site and check it, and tell the owner what changed.
6. For a big or risky change, use a branch and a pull request so it can be looked at first.

**If something breaks on the live site:** `git revert <the commit>`, then `git push`. Never force-push.

## Where things are

| Part | Files |
| --- | --- |
| Claim and leave | `index.html`, `js/`, `css/style.css`, `assets/` (form templates), `tests/` |
| Offline and reminders | `sw.js`, `js/pwa.js`, `manifest.webmanifest` |
| Name card scanner (new) | a third tab: `js/cards.js` and `css/cards.css`. The full brief is in `NAMECARD-TASK.md` |
| Accountant's dashboard | a separate repo, `wfc-claims-dashboard`. `js/accounts.js` sends claims and leave to it, so changing what is sent means changing both |

More detail is in `README.md`.

## Rules

- **Raise the `?v=` number** in `index.html` with every change to a script or style (new files too). The offline worker keeps saved copies, so without this phones keep the old files.
- **Add or update a test** when you change how claims or leave work, and keep all tests passing.
- **This repo is public.** Never commit API keys, tokens or passwords, real receipts, name cards, contact lists, photos or exports. Test data must be made up.
- **No server.** GitHub Pages only serves files: plain HTML, CSS and JavaScript. If something needs a server or an AI key, talk to the owner first.
- **Name cards are personal data.** Keep contacts with the person who scanned them (their device or their own Drive). Say where data is stored and which outside services are called.
- **People have data saved in their browser** (unfinished claims, snapped receipts). Do not rename or clear existing storage. Start new names for the scanner with `cards-`.
- **Ask first** before changing sign-in settings (Google or Microsoft), the address claims are sent to, or `sw.js`.
- Do not add a second service worker; new libraries go in `cards-lib/`.
- **Look:** match Flow (the colours at the top of `css/style.css`) and make it work on a phone.

## When you tell the owner

Say what changed, how you tried it (including a phone-width screen), and anything new it stores or connects to.
