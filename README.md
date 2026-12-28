# BBM Legal website

Live: https://chedevs1111.github.io/bbcm-website/

BBM Legal is a legal consultancy, not a law firm (registered company: BBCM Legal Solutions (Pty) Ltd). Never describe it as a law firm or as attorneys, and do not say that it prepares court papers: section 33 of the Legal Practice Act 28 of 2014 keeps that for legal practitioners. The web address keeps the old `bbcm` spelling so existing links keep working.

Plain HTML, CSS and JavaScript. No build step: edit a file, push to `main`, and GitHub Pages updates.

- **Contact details:** in the `contact` section of `index.html`. The number and email also appear on the other pages, so search all `.html` files when changing them.
- **Email:** forms and enquiries go to enquiries@bbm.africa, bookings to bookings@bbm.africa, and claims to claims@bbm.africa (`mailbox` in `site.js`).
- **Uploading elsewhere:** `python3 tools/make-upload.py` writes a zip for `https://bbm.africa/`, ready to unpack in the web folder of the host.
- **Logos:** six variations in `logos/`, compared at `/logos/`. `tools/make-logos.py` redraws them all, and also writes the animated Pillars logo into the header of every page.

Video and photos are from Pexels (free licence): video 8061667; photos 6077964 writing, 8729948 desk, 41307881 union-buildings, 6077091 library, 33610290 hands, 6482271 homework, 4626268 house, 8730985 signing, 8111884 meeting, 8111876 folder, 28722063 columns, 8204963 mediator, 8111891 laptop, 7876042 table, 8111895 handshake. They show models, not staff. The Pexels licence does not allow them to be used in a logo or trade mark.

After changing `style.css`, `site.js`, `home.js` or `chat.mjs`, raise the `?v=` number in every `.html` file so returning visitors get the new file.

## Moving parts and tools

- The gold-line background is drawn by `site.js`; scroll and logo animations are in `style.css`. `site.js` adds `.in` to each heading, paragraph and photo when it first comes into view, so do not use `in` as a class name for anything else. "Pause motion" stops the video, background and logo shine. Visitors whose device asks for less motion start with it off.
- The folded navy and gold background in the dark sections is one small WebGL picture (`fold` in `site.js`), copied into every `canvas` with `data-tone="dark"`. Without WebGL those sections keep their plain colour.
- `chat.mjs` is the WhatsApp assistant. Its answers are the `ANSWERS` list and its questions are the `ASK` list: fixed wording, no AI. It hands over through `handOver` in `site.js`, like the forms.
- The property guide's questions and answers are the `STEPS` list in `home.js`.
- The checklist and guide save nothing, because a computer may be shared.
- The enquiry form opens the visitor's own WhatsApp (083 762 7112) or email app. The same request is also saved in the members' desk (`desk/`), which reads its "Label: value" lines, so change both together. The notes under the forms and `privacy.html` say so: keep them true.
- `desk/` is the members' area on https://bbm.africa/desk/: WhatsApp CRM, Email CRM, Legal Document Generator and BBM Leads Hunter. It needs PHP, so it does not run on GitHub Pages, which sends visitors to bbm.africa.
  - `api.php` and `lib.php` hold the server side. People, chats and saved matters live in `~/bbm-desk/` on the hosting, OUTSIDE the web folder, with a copy for each of the last 30 days worked. Never put that folder or a backup in this repository: it is public.
  - `widget/` is the iPhone widget (for the free Scriptable app) and its setup page. It reads `api.php?do=widget`, a read-only summary, with a key made on the desk under Settings. Only hashes of the keys are kept, in `~/bbm-desk/phones.json`. A new password does not cancel phones: cancel them in that list. The urgent words in `lib.php`, `agent.mjs` and `whatsapp.mjs` must stay the same. `presentation/widget.html` explains the widget. The widget parameter `whatsapp` or `email` shows one CRM. Its ready replies (`REPLIES`) copy `QUICK` and `FOLLOW` in `desk/whatsapp.mjs`: change them together.
  - `presentation/members.html` explains the whole members' area, linked as "How it works" in the Members menu and on the sign-in page. Its screens show made-up people and firms: never use real ones. `BBM-leads-example.xlsx` was made with `desk/excel.mjs`; make it again if the columns change.
  - `presentation/kombi-designs.html` shows 13 wrap designs on photos of the real kombi, the long high-roof Toyota Quantum (5 915 x 1 950 x 2 280 mm). The pictures are in `presentation/kombi/`. Facets is the chosen design. `kombi-designs.pdf`, `kombi-designs-vectors.zip` and `kombi-facets-measurements.pdf` were drawn for the shorter 5 265 mm model: do not print from them.
  - `widget/mac/` is the Mac desktop widget, one Swift file with no Xcode needed. `build.sh <folder>` builds it, and `build.sh <folder> test` makes a copy that only talks to `localhost:4811`. It uses the same summary and its own key, kept in the Keychain. The summary is never saved to disk.
  - BBM Leads Hunter is `hunter.js` (screen), `leads.mjs` (rules), `leads.php` (finding) and `pipeline.php` (the agents that send, read answers and report). It adds 10 law firms a day from `~/bbm-desk/pool.json`, a list made from Overture Maps and OpenStreetMap data (keep the credit on the screen, and add new firms at the end) and kept off this public repository. `pipeline.php` checks the law again before it sends: one email per address to ask permission (`asked.json` holds only hashes), marketing only after a yes, never after a no, 30 emails a day. Do not loosen these. Have an attorney check the wording.
  - The daily 40 on the same page: `hunt_forty` in `leads.php` picks 40 South African firms the first time the page is opened on a weekday, and `excel.mjs` makes the Excel file in the browser. The firms come from `~/bbm-desk/forty.json` (add new ones at the end); `forty-given.json` remembers each day's 40, so do not delete it. Both hold contact details: keep them out of this repository. Firms already on the desk are left out.
  - The agents are fixed rules, not AI. A cron job on the hosting runs `pipeline.php` every 5 minutes: Finder (the day's 40, weekdays), Inbox (a no is final, a yes is confirmed by a person), Sender (one email a run, working days 08:00 to 17:00), Follow-up and Reporter (weekdays at 18:00, by email and, once connected, WhatsApp). Sender and Follow-up are off until a member turns them on, and wait unless the list was checked against the National Opt-Out Registry in the last 30 days. `reports.json` keeps 30 reports. `whatsapp.json` holds the keys of Meta's WhatsApp service: never put it here.
  - `whatsapp.php` sends and receives WhatsApps through Meta's Cloud API once a member connects it on the WhatsApp CRM tab; until then the desk opens WhatsApp with the words ready (`report.js` shows the connection and the daily report). Meta delivers to `api.php?do=hook`, and each delivery must carry a signature made with our app secret. Incoming messages wait in `arrivals`, like website requests. Free words go only within 24 hours of someone's last message; later only the templates in `WA_TEMPLATES`, which Meta must approve again if you change them. The server itself writes only to law firms that said yes; the first question by WhatsApp is always sent by hand, counts as the one question, and shares the limit of 30 a day.
  - The password is a hash in `~/bbm-desk/password`. Members change it under Settings. If it is lost, put a new bcrypt hash in that file through cPanel's File Manager.
  - Emails are read straight from the account's own mail folders and sent by the hosting's mail server, so no mailbox password is stored.
  - WhatsApp opens with the text ready and a person presses send. Automatic sending would need Meta's paid WhatsApp Business API.
  - Each document someone downloads, prints or emails from the generator is also sent as a PDF (`pdf.mjs`) to documents@bbm.africa (`DOCUMENTS_TO` in `lib.php`).
  - `documents.mjs` holds the wording of every document, and `divorce.mjs` the seven divorce papers. The page, the Word file and the PDF are made from the same blocks. After a change to the wording, run `node --test`.
- `booking.html` and `booking.js`: the visitor picks a day and time and sends it on WhatsApp or email. It is a request, not a live diary: the firm confirms it from the enquiry desk. Consulting hours and days off are the three lines in `hours.mjs`. `next.mjs` reads them too, for the "Next open day" card on the home page.
- `court-days.mjs` (used by `booking.js` to skip weekends and public holidays) is a copy of `src/deadlines.mjs` from the bbcm-agents repository, where it is tested.

## Pages

- `index.html`: home. `services.html`: the five services in detail. `booking.html`: book a call. `privacy.html`: privacy notice. `404.html`: shown for broken links.
- The header and footer are repeated in each page, so change them in all six.
- `404.html` has `<base href="/bbcm-website/">`. Change it to `/` if the site moves to its own domain, and update the `chedevs1111.github.io` addresses in the page heads.
- Legal wording was checked in December 2026 against the Divorce Act and the Justice Department's divorce, maintenance and domestic violence pages. The notes on pensions (GD v Minister of Home Affairs, October 2026) and foreign marriages (N.P. v Minister of Justice, [2026] ZAWCHC 343) come from published summaries, not the judgments. The mediation wording was checked on 21 December 2026 against the Gauteng Division's mediation protocol of 22 April 2025. An attorney should review all of it.
