# WFC Claim Builder

Staff attach their Touch 'n Go statement, fuel receipts and other receipts. The page fills the WFC monthly claim form, makes the PDF, zips everything into one folder and prepares the email to the accountant.

Everything runs in the browser. Files are never uploaded anywhere, except the optional **Claude backup** (photos go to Claude only when a key is saved in the **Claude** panel) and that the **Create Gmail draft** / **Create Outlook draft** button (see below) puts the zip into the user's own Gmail or Outlook when they press it.

## First use

The first page is a **Sign in** page with two buttons, **Continue with Google** and **Continue with Microsoft**. Signing in only tells the page who is using it (name and email); nothing is sent and no mail permission is asked yet. It does three things:

- the signed-in email becomes the **From** of the email (there is no From box any more);
- the email step shows **one blue button for that person's own mail**: *Create Gmail draft* for Google, *Create Outlook draft* for Microsoft;
- the top bar shows the email with **Sign out**.

**Continue without signing in** (small link under the buttons) keeps the older behaviour, for someone whose email is neither Google nor Microsoft: Gmail link, .eml file, no From. The sign-in is remembered for that browser tab only (close the tab = signed out; a refresh keeps it). It is a convenience, not a lock: the claim is built on the person's own PC either way. **To** starts as the accountant, agnes@yutech.com.my, and can be typed over. The browser remembers the claimant name on that PC. Settings also holds the accountant's first name and the public-holiday list.

## Run it

- **Windows, quickest:** double-click `Start.bat` (needs Python) and the page opens at http://localhost:8080/.
- **For all staff:** put this whole folder on any static host (Netlify Drop, GitHub Pages, a company web server, SharePoint site). No server code, no build step.

## On the phone: home-screen app, no signal needed

Flow is an installable web app (`manifest.webmanifest`, display *standalone*, plus `sw.js`, the service worker, and `js/pwa.js`).

- **Put it on the home screen** (iPhone: Safari, Share, *Add to Home Screen*; Android: Chrome menu, *Install app*). A slim bar and the account menu entry **Put Flow on my phone** show these steps on phones that have not done it yet. On iPhone this matters twice: only a home-screen app has storage Safari will not clear after a week without a visit, and only a home-screen app can get notifications. An icon added before this change opens Safari (the old manifest said *minimal-ui*, which iPhone treats as a bookmark): remove it and add it again.
- **No signal:** the first visit saves the page, its scripts and the receipt-reading engine (about 17 MB, fetched quietly a few seconds after the page settles, never on a data saver or 2G). After that **Snap a receipt** works with no signal at all: the photo is checked, kept in the app (IndexedDB) and read on the phone (Claude is not asked while offline). A slim bar says *No signal* and, when the signal returns, *You are back online*; if the person signed in with Google and snapped receipts that are only on the phone, it offers **Copy now** (one tap: Google needs a click to connect Drive) and copies them to their own Google Drive folder *WFC Receipts*. Drive stays optional.
- **How the saved copy is kept right** (`sw.js`): the page itself is always fetched from the internet first (5 s, then the saved copy), so an update is never missed. Script, style and library addresses carry `?v=NNN`, so a saved copy of an address is always the right one: **bump the `?v=` number in `index.html` with every change** (the old copies are dropped by the service worker). It never touches Google, Microsoft, the dashboard or Claude. Test: `node tests/sw.test.js`.
- To test offline in the preview: open the page once, wait ten seconds, stop the local server and reload; the page, a snap and its reading still work.

## Claim reminders (push notifications)

A friendly notification, with the phone's normal notification sound, on the **1st, 8th, 13th and 15th** of each month at about 9 am (Malaysia time), until the person has sent last month's claim. Never more than four a month. Words (set in `sw.js`, mirrored in `js/remind.js`, kept equal by `tests/remind.test.js`): 1st-7th *Time to claim your October expenses*; 8th-12th *Friendly reminder: October claim*; 13th-14th *October claims close in 2 days*; 15th *Last day for October claims*.

- **Setup per person:** account menu, **Claim reminders**, type the name used on claims, **Turn on reminders**, allow notifications. A test notification is shown at once. On an iPhone this only works from the home-screen app (iOS 16.4 or newer); the dialog says so and opens the install steps.
- **The sender** is the accountant dashboard's Google script (`WFC Claims Dashboard/backend/Code.gs`, version 7 or newer): the phone's push address and name go to its *Reminders* sheet; a daily trigger pings people whose claim for last month is not in the inbox. Until that script is updated and `setupReminders` has been run once (steps in the dashboard README), the **Claim reminders** menu item stays hidden (the inbox's ping has no `remind: true`).
- **For everyone, no setup:** on the 1st-15th a slim bar says *October claims are open until 15 November (6 days left)* until a claim for that month has been saved on this device. *Not now* hides it for the day. (`Remind.markClaimed` on Save; `Remind.needsNudge`.)
- A web page cannot pick its own notification sound or schedule a notification by itself; the sound is whatever the phone uses for notifications, and the push has to come from a server, which is why the inbox sends it.

## E-receipts from Gmail (Find e-receipts in Gmail)

Step 2 has **Find e-receipts in Gmail** for people signed in with Google. One tap, Google asks once to let Flow *view* email (`gmail.readonly`), then `js/mailrcpt.js`:

1. searches only the claim month for emails that look like receipts (receipt/invoice/booking/itinerary/resit/收据 words in the subject, a known sender such as Grab, Shopee, AirAsia, Agoda, Anthropic, Runway, Stripe, or a PDF named receipt/invoice), 60 at most, opens up to 40;
2. lists them (sender, subject, date, *PDF attached* / *Photo attached* / *Email only*), ticking the ones with a PDF or photo and the ones that say receipt or invoice; newsletters and shipping notices are left out;
3. adds the ticked ones to the claim like dropped files: attached PDFs and photos as they are (an invoice and its receipt come together and join on one line), and an email with no attachment as a one-page PDF printed from its text (`Email receipt`, named `2026-10-12 Grab - Your Grab E-Receipt.pdf`).

Everything happens in the browser; the access token is kept in memory for about an hour; nothing is stored or sent except what any receipt goes through (the optional Claude backup may read a file Flow cannot). Not for the Chinese-language mail body (the PDF maker has no Chinese font): such an email is skipped with a note. Tests: `node tests/mailrcpt.test.js`. **Setup note:** the Google client is in Testing mode, so only the listed test users can use it, and `gmail.readonly` is a restricted scope: more than 100 users would need Google's verification.

## A refresh does not lose your claim

The unfinished claim (the form boxes, the TNG statement, every line with its files, the ticks and typed-over amounts, and the step you were on) is kept on this computer, in the browser, a moment after every change (`js/draft.js`). Refresh, close the tab or come back tomorrow and it is put back, with a note at the top. **Start over** (top bar, or in that note) removes everything on the page and the kept copy, and sets the page to the first visit (the claimant name stays). The kept copy is removed after 30 days. Nothing leaves the computer. Photos that were still being read when the page closed are read again.

## What it does

The expense claim is four steps, one form on screen at a time. The circles at the top (1 Details, 2 Files, 3 Check, 4 Save and email) turn green as each step is filled in completely, and the line between them turns green too. Click any circle to jump to that step, or use the Back / Next buttons. **Save my claim stays locked until all four are green**; the note under it lists what is still missing, with a link to that step.

1. **Details:** claimant, month (it opens on **last month**, because October is claimed by 15 Nov and November by 15 Dec), optional days off (leave).
2. **Files:** one box. Drag everything in at once, paste with Ctrl+V (files copied in Explorer, or a copied image), or click to browse. The app looks inside each file and sorts it:
   - TNG statement PDF: toll rows are read and checked against the rules below.
   - Eleven Labs / Runway style invoice + receipt PDFs: filled in automatically (merchant, date, amount in MYR, invoice number). The invoice and its receipt share one line.
   - Agoda hotel receipt PDF: hotel, check-in date and MYR total are filled in (category Accommodation).
   - Photos: added as a Petrol line, because they are usually petrol receipts. Staff type the date, station, receipt no. and amount beside the photo (the date is pre-filled from the photo and shown in amber to check). Change the category if it is something else.
   - The amount is always the **final amount paid**. On a Petronas Budi95 receipt that is the TOTAL after the subsidy (RM60.00), never the pre-subsidy item line (RM116.68). If the TOTAL cannot be read, it is the item line less the subsidy; if that cannot be worked out either, the box is left blank (amber hint) rather than guessed.
   - **Claims are always in ringgit.** An invoice or receipt in USD (or SGD, EUR, GBP ...) uses the RM amount printed on it ("Charged RM46.70 using 1 USD = 4.2452 MYR"). If only the foreign amount is shown (an invoice before its receipt), it is converted at that day's European Central Bank rate, shown in amber with a note saying so; add the receipt, or type the figure from the card statement, to replace it. The rate lookup sends only the currency code and the date, never a file. If it cannot be reached the box stays blank with a hint.
   - **MBSJ Flexi Parking monthly receipt** (the email, saved as PDF with Print > Save as PDF, or pasted as a screenshot): category Parking, name MBSJ Flexi Parking, amount = the **Payment** line (RM84.80), never the table Total underneath, which also adds the next period.
   - **How the reader copes with dot-matrix petrol slips (Nov 2026):** the slips are printed in dots, often faint, curved or stained, and the engine's page reading mangles dates and digits ("11QCT20286", "RMS8 . 37"). So after the first page reading the tool (1) reads the cut-out again with faint print brought out (adaptive threshold), (2) re-reads the key lines one at a time from the photo's own sharpness, three ways (plain, dots blurred together, larger), and (3) lets all readings vote. The parser then repairs what is left: a date written "112CT2026" or "RA0CT2026" is understood from the month and year (the claim month and year are the anchors), the Petronas invoice number is six hex characters (G read for 6, O for 0), a lost leading 1 in "RM 30.57" is put back when it cannot be less than the subsidy, and on a subsidy slip the sums are checked: item - subsidy = total, litres x pump price = item, previous - litres = remaining. A total that does not add up is corrected from the litres when two lines agree on them. A shop name that no two readings agree on, a fuel brand read badly, or a label of the slip ("Subsidy Information") is left blank rather than guessed. Slips from one claim carry the litres left in the month, so their order is known: a slip dated before the one it follows is flagged. Typed-over values are never touched. Tests: `node tests/photos.test.js` (real readings of five slips, fixtures in `tests/fixtures`).
   - **E-invoice screenshot (the best source for a petrol slip):** the QR code on a Petronas slip opens that slip's e-invoice page (ron.ac). A phone screenshot of that page (invoice number, exact date and time, shop and legal name, total) is read exactly and fast, so for a slip that will not read well, scan the QR, screenshot the page and drop the screenshot in. The tool does not fetch that page by itself: the QR holds only a link (its code starts with the invoice number), the page sits behind an anti-bot check, and decoding the QR from a photo of dot-matrix print worked on only 1 photo in 10 in tests.
   - **How photos are read:** on this PC, no AI service. The reader (Tesseract, high-accuracy model, about 17 MB the first time) finds the paper in the picture, erases everything round it (keys, desk, stickers), straightens a tilted strip, tries the picture turned 90 / 180 / 270 degrees if the first look is poor, reads it in several page layouts, and **votes** across the readings so one misread digit is outvoted. Digits the print loses are repaired (S for 5, G for 6, a missing decimal point after RM). Dot-matrix thermal print (petrol slips) is the hard case: amounts are usually right, dates, receipt numbers and names often are not, so every guessed box is amber and the photo is one click away to check.
   - **The Claude panel:** the **Claude** button in the top bar (a dot shows its state: grey not connected, orange key saved but not tested, green connected, red not working) opens one place to paste the key and press **Save and test**, **Test connection**, **Remove** the key, pick the model, see what Claude has cost this month on this PC, and choose **when** Claude reads: *Camera photos first* (default), *Only when needed*, or *Off*. The key stays in this browser and is kept per address (the live site and `localhost` each need it once).
   - **Claude first (optional, per PC):** with a key saved, **Claude reads every camera photo first** (they can be blurry; one call, about RM 0.03, a few seconds). When it finds an amount and a date, is not unsure and nothing looks wrong, that is the reading and the slower reader on this PC is skipped. Otherwise the reader on this PC checks the photo too and the two are compared (when the slip's own sums add up they win over Claude). If Claude errors (bad key, no credit, no internet) the reader on this PC reads it and the line says why. A "not a receipt" answer refuses the file with the reason. Choose *Only when needed* in the Claude panel to use Claude only as the backup below. What Claude said about a reading ("Read by Claude: ...") sits inside **Edit details** under "About this reading", so each line shows only its short "Please check" status. The files-step line says whether photos go to Claude. PDFs are never sent. Screenshots (PNG, or a file named Screenshot) are read on this PC first, where they read exactly, and go to Claude only if that fails. Test: `node tests/planb.test.js`.
   - **Claude backup (optional, plan B):** With no key, nothing changes and nothing is ever sent. With a key, Claude is asked about a photo (one call, about RM 0.03) only when the normal reader cannot read it, it fails, or its answer looks wrong: no amount, no date, an amount that does not add up, a date in the future or over four months old, or an amount that is too small or too big for the type (petrol under RM10 or over RM400, for example). A normal receipt never goes to Claude. The line then says "Checked again with Claude" and what changed. Without a key the odd result still gets a "Please check" note. At most 60 Claude calls per page visit. Code: `js/planb.js`, test: `node tests/planb.test.js`.
   - Photos are read after the **paper is cut out** of the picture (a receipt lying on a keyboard or desk no longer picks up the keys as text), and a receipt held **sideways** in the frame is turned until it reads. A clinic (**Klinik**, Clinic) receipt is always category **Medical**, with the clinic's full name.
   - Clinic receipts: the amount is read even when it is only written in words ("RM SEVENTY FIVE ONLY"); category Medical.
   - Anything else is checked first and **refused with a reason** (shown under the box): a WFC claim or leave form, a medical certificate (use the Leave tab), a PDF with no receipt wording, a file with no amount, or a photo too blurry to read ("re-attach a clearer photo"). A blurry photo whose numbers can still be read is accepted. For files that could not be read, "Add anyway" lets you type the details by hand (for example a handwritten hotel bill).
   - Use "Attach to" to put several files (hotel receipt + bill + payment proof) on one claim line.
3. **Check:** nothing is locked. Every field on every line can be typed over, including the amounts. **+ Add a line manually** adds a line with no file (a cash expense, say). The toll and parking lines are calculated from the ticked trips, but you can type a different amount, date, name or receipt no. over them; the line then says "Changed by you · calculated RM x" with a **Use calculated** link to go back, and the toll check list PDF records the difference. "See which trips" shows each toll row and why it was counted or not; tick or untick to override.
4. **Save:** the claim form (.xlsx and .pdf) lists fuel first, then toll, parking, medical, AI tools, accommodation and any other claims (by date within each group). It downloads `Claim - <Month Year> - <Name>.zip` containing the claim form (.xlsx and .pdf), the original TNG statement, a **TNG toll check list PDF** (every trip with a ticked or unticked box and the reason, so the accountant can see exactly which trips count), and each receipt renamed `Receipt 01 - Petrol - 06-09-2026.jpg` (the number matches the line on the form).
5. **Email:** subject `Claim - <Month Year>`, to the accountant, from the signed-in email. After **Save my claim** the page shows **one big blue button**, matched to the account that signed in; everything else is small and tucked under **Other ways to send** (so nobody has to pick between six buttons). Once the claim is saved, **Save my claim** itself turns white so only one button is blue.
   - **Google sign-in: *Create Gmail draft*** (after the one-time setup below) puts the To, Subject, message **and the zip** into a draft in the user's own Gmail Drafts and opens it in a new tab. Nothing is sent.
   - **Microsoft sign-in: *Create Outlook draft*** (after the one-time setup in "Outlook draft with the zip attached") does the same in Outlook (work, school or personal), through the Microsoft Graph mail service, and opens the draft in Outlook on the web. Until that setup is done the blue button is **Download email for Outlook** (see below).
   - *Other ways to send:* *Open Gmail / Outlook without the file* (To / Subject / message filled in, attach the zip yourself), *Download email file (.eml)* (opens in Outlook / Apple Mail with the zip already attached), *Download zip again*, and *Share...* (phones).

## The accountant's dashboard (optional)

When an **accountant's dashboard address** is set (Settings, or built in as `DEFAULTS.dashApi` in `js/app.js`), **Save my claim** also puts the claim on the dashboard site (the separate *WFC Claims Dashboard* project): the claim's lines, the claim form, the TNG statement, the toll check list and each receipt. **Save my leave form** does the same for a leave application, which shows on the dashboard's **Leave** tab: type, dates, working days (Monday to Friday without the public holidays in Settings), reason, the leave form (PDF and Excel) and any medical certificate. The email with the zip is unchanged, and the dashboard cannot stop the email: if it is unreachable the page says so and offers **Try again**. If the inbox has not been updated for leave yet, the page says the leave form was saved and emailed but not sent to the dashboard.

- A tick box *Also show it on the accountant's dashboard* appears under **Save my claim** only when an address is set (it also covers leave forms). With no address nothing is sent and nothing shows.
- Saving the same month again replaces the earlier version on the dashboard, and its status goes back to *New*. A leave form is replaced when the same person saves it again with the same start date; a different start date is a second application.
- Files over 7 MB are left out (the page names them); they are still in the zip.
- For a local demo, open the page as `.../?dash=http://localhost:8787/api` (the dashboard project's `Start Demo.bat` does this). Only `http://localhost` / `127.0.0.1` addresses are accepted from a link, so a link can never send claims to another server.
- No login yet, by design for the demo. See the dashboard project's README, "Before real use".
- Code: `js/accounts.js` (sender), test: `node tests/accounts.test.js`.

## Outlook draft with the zip attached

The Microsoft twin of the Gmail button, for colleagues on Outlook / Microsoft 365 (also personal outlook.com, hotmail and live addresses). It needs a Microsoft **application (client) ID** (a public value, not a secret). Register the app once for the whole team (free):

1. Open https://entra.microsoft.com (or portal.azure.com > Microsoft Entra ID), signed in with a WFC Microsoft account, then **Identity > Applications > App registrations > New registration**.
2. Name it *WFC Claim Builder*. Under **Supported account types** choose **Accounts in any organizational directory and personal Microsoft accounts** (this lets both work and personal accounts sign in).
3. **Redirect URI:** choose the platform **Single-page application (SPA)** (not Web) and enter `https://zzllchen.github.io/wfc-claim-builder/auth-redirect.html`. Press **Register**. Then **Authentication > Add a platform / Add URI** and add `http://localhost:8080/auth-redirect.html` if people also use `Start.bat`.
4. **API permissions > Add a permission > Microsoft Graph > Delegated permissions:** tick **Mail.ReadWrite** (the sign-in ones, `User.Read`, `openid`, `profile`, `email`, are already covered). Microsoft has no smaller permission for making a draft; it is called "read and write your mail", and the page only ever creates one draft.
5. Copy the **Application (client) ID** from the Overview page and paste it into `DEFAULTS.msClientId` in `js/app.js` (or, to try it on one PC first, **Settings > Microsoft app ID**), then commit and push.

**Without the app ID (how it works today):** **Continue with Microsoft** still works. It does not sign in; the email step shows one blue button, **Download email for Outlook**, which downloads one email file (`.eml`) with the To, Subject, message and the zip already attached. Double-click it and it opens as a new message in the person's own Outlook (desktop or new Outlook), ready to Send. This is also the right route for an Outlook whose mailbox is **not** on Microsoft's servers (for example a company mail host used through Outlook): the Microsoft draft button above only works for real Microsoft mailboxes (Microsoft 365, outlook.com, hotmail, live). yutech.com.my mail is hosted at dynamail.asia (checked 16 Nov 2026), so Chow and William should use the email file. After the first three downloads on a PC the page shows a one-time tip: in the browser's download list choose **Always open files of this type** for the `.eml` file (and Windows must open `.eml` with Outlook), and from then on one click opens the draft in Outlook by itself.

What to expect:

- Sign-in asks only who you are. The mail permission is asked the first time someone presses **Create Outlook draft** (a Microsoft popup; once per browser tab).
- **Work / school accounts:** if the company limits what users may approve, Microsoft says an administrator has to approve the app first (the page then says "Your company has to approve this app in Microsoft first"). The admin can approve it for everyone once, in Entra under **Enterprise applications > WFC Claim Builder > Permissions > Grant admin consent**. Until then use *Download email file (.eml)*.
- The zip goes into the draft in pieces (Microsoft takes 4 MB at a time); the draft keeps the usual limit of the mailbox (about 20-35 MB).
- The sign-in popup is finished by `auth-redirect.html` (next to `index.html`): it hands Microsoft's answer back to the page and closes. The Microsoft sign-in library is bundled in `vendor/` (MSAL.js 5.29.1, MIT licence) and only loads when a Microsoft client ID is set.
- Tests: `node tests/login.test.js` (stand-ins for Google, Microsoft and the Graph mail service; no real account is touched). The real Microsoft popup, consent and a real draft have **not** been tried with a real account yet.

## Gmail draft with the zip attached

A web page cannot attach a file to Gmail through a link, so this button uses the Gmail API with the person's own Google sign-in. The permission asked for is "Manage drafts and send emails" (`gmail.compose`); it cannot read the mailbox. It needs a Google **client ID** (a public value, not a secret). Set it up once for the whole team:

1. Open https://console.cloud.google.com and create a project (for example *WFC Claim Builder*).
2. **APIs & Services > Library:** search for *Gmail API* and **Enable** it.
3. **OAuth consent screen** (shown as *Google Auth platform* in newer consoles): choose **External** (choose **Internal** if everyone is on one Google Workspace domain, which skips the warning in step 6), give it a name and your email, and add the scope `https://www.googleapis.com/auth/gmail.compose`. Leave publishing status on **Testing** and add every colleague's Gmail address under **Test users** (up to 100).
4. **Credentials > Create credentials > OAuth client ID:** application type **Web application**. Under **Authorized JavaScript origins** add `https://zzllchen.github.io` (and `http://localhost:8080` if people also use `Start.bat`). No redirect URI is needed.
5. Copy the **Client ID** (it ends in `.apps.googleusercontent.com`). The team's ID is already built in (`DEFAULTS.gmailClientId` in `js/app.js`, project *WFC Claim Builder* under marketing.wfcsystems@gmail.com), so colleagues need nothing. Someone using their own project can paste theirs in **Settings > Google client ID**.
   - **Test users must be real Google accounts.** Google silently refuses to add an address that is not a Google account (for example a work address on another mail provider), so the Gmail draft button works only for people who sign in with a Google account. Add each such person under **Audience > Test users**, one at a time.
6. On first use Google shows "Google hasn't verified this app": choose **Advanced > Go to WFC Claim Builder**, then allow. In Testing mode Google asks again about once a week.
   - **Sign in with Google:** the login page asks Google only for name and email (`openid email profile`). The Gmail permission (step 3's scope) is asked when someone presses **Create Gmail draft**. While the app is in Testing, an account that is not a test user is refused at the login page ("Google would not let this account in"); it can use **Continue without signing in**.

The draft appears in the Gmail account that was signed in, with the zip attached; open it from the link under the button and press Send.

## Leave application

The **Leave application** tab fills the WFC leave form: employee name, type (annual / sick / unpaid / personal / other, ticked on the form), reason, from / to dates, signature and date signed. The balance boxes stay blank for the office. It makes `WFC - OCT Leave form (6Nov).xlsx` and `.pdf` (month = month signed, date = first day of leave) and prepares an email subject `Leave application - 6 Nov 2026`. For sick leave, drop or paste the **medical certificate (MC)** photo or PDF: the dates, "Sick" and the diagnosis are filled in from it (amber, check them), and the MC is saved and emailed with the leave form. A photo held **sideways or upside down** is turned until the title "Medical Certificate" is found (this takes 20-30 seconds); **only the days after "From ... To" count** (the date the MC was given, usually in a corner, is not a day off: two one-day MCs given on the 19th for the 19th and the 20th make a leave from the 19th to the 20th, and each certificate shows only its own day; "resume duties from" and "re-examined on" dates are ignored); the title is matched loosely (one misread letter is fine) and so are phrases only an MC has ("unfit for the proper performance", "Not valid in court"). If the "Diagnosis:" label is lost, a common complaint standing on its own line (headache, fever, flu...) is used. Test: `node tests/mc.test.js` (the fixture has the name and IC number removed: this repo is public). Saving a leave form always adds its dates to the expense claim's days off (no tick box: leave days are never claimed for toll).

## Name cards

The **Name cards** tab (`js/cards.js`, `css/cards.css`) scans a name card by camera, file, drop or Ctrl+V (with an optional back side), lets the person correct what was read, books a meeting, and prepares a short introduction to send by WhatsApp or email (the person presses Send there). It lists appointments and contacts, adds a meeting to Google Calendar or the phone calendar, alerts 1 hour before while Flow is open, and exports contacts as CSV or vCard. Test: `node tests/cards.test.js`.

- **Stored on this device only:** contacts and card photos in IndexedDB `cards-db`, listed per signed-in email (ones saved without signing in show to whoever uses that browser); the person's name, title and introduction in `cards-me:<email>`; alerts already shown in `cards-notified`. There is no cloud copy: clearing the browser's data removes them, so export now and then.
- **Sent out:** the card photo goes to Claude to be read, through `PlanB.send` (the person's own key if saved, otherwise the company connection, which shares its daily limit with the receipt scanner). Claude's answer is also remembered by `js/planb.js` in `wfc-claude-answers` on this device (the last 120 answers), and deleting a contact does not remove it from there. With no connection the details are typed by hand.

## Where files are saved

The first time you press Save my claim, the browser asks you to pick a folder on this PC (Chrome or Edge). That choice is remembered **on this PC only**, so each colleague picks their own.

```
<chosen folder>/
  September 2026/                       claim form (.xlsx + .pdf), TNG statement, toll check list, receipts
  Claim - September 2026 - <Name>.zip   the zip to email
  Leave form/                           leave forms (.xlsx + .pdf)
```

- Change it any time: **Change folder** next to the Save my claim button, or **Settings > Save location** (also has **Forget**).
- Saving the same month again updates that folder. Only files this app wrote earlier are replaced or removed; other files you put there are never touched.
- Browsers without folder access (Safari, Firefox, phones) download the zip instead. After a browser restart, Chrome may ask to allow access to the folder again.

## Toll rules

Counted: every toll on a **work day** (Mon-Fri) **anywhere in Malaysia**, including trips outside KL / Selangor, that is not a public holiday and not a day off.
Not counted: Saturday, Sunday, public holidays, days off (leave days, entered above or added from the Leave tab; these are holidays or trips home), **all parking** (personal by default: the Parking card under the claim lines lists every charge with a tick box, tick the ones to claim), reloads.

- The public-holiday list is a best-effort 2026 list. Check the Islamic holiday dates against the official gazette, add Selangor / one-off holidays, and add the next year's dates in Settings.
- Settings (names, email, lists) are remembered in the browser it is used in.

## Files

```
index.html          page
css/style.css
js/app.js           screen logic
js/tng.js           TNG statement reader + toll rules (also runs in Node for tests)
js/xlsx.js          fills the claim form by patching the base workbook (layout, logo and fonts unchanged)
js/pdf.js           claim form PDF + toll check list PDF
js/ocr.js           reads receipt photos on-device (Tesseract.js)
js/petrol.js        turns the OCR text into date / amount / station / receipt no.
js/receipts.js      reads invoice / receipt PDFs
js/mail.js          Gmail link and .eml draft
js/gmail.js         Google sign-in (who are you) and the one-click Gmail draft with the zip attached (Gmail API)
js/outlook.js       Microsoft sign-in and the one-click Outlook draft with the zip attached (Microsoft Graph)
js/auth.js          who signed in on the login page (this tab only)
auth-redirect.html  finishes the Microsoft sign-in popup
js/accounts.js      sends a saved claim to the accountant's dashboard inbox (optional)
js/cards.js         the Name cards tab (styles in css/cards.css)
js/folder.js        remembered save folder (File System Access API)
assets/             base claim form (from the October form) and logo, embedded as data
vendor/             pdf.js, JSZip, jsPDF, MSAL.js (bundled, no internet needed)
```
