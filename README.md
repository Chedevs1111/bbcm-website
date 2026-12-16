# BBCM Legal website

Live: https://chedevs1111.github.io/bbcm-website/

Plain HTML, CSS and JavaScript. No build step: edit a file, push to `main`, and GitHub Pages updates.

- **Contact details:** in the `contact` section of `index.html`. The number and email also appear on the other pages, so search all `.html` files when changing them.
- **Logos:** six variations in `logos/`, compared at `/logos/`. `tools/make-logos.py` redraws them all, and also writes the animated Pillars logo into the header of every page.

Video and photos are from Pexels (free licence): video 8061667; photos 8152739, 6077964, 8152733, 8729948, 41307881, 7875834. They show models, not staff. The Pexels licence does not allow them to be used in a logo or trade mark.

After changing `style.css`, `site.js` or `home.js`, raise the `?v=` number in every `.html` file so returning visitors get the new file.

## Moving parts and tools

- The gold-line background is drawn by `site.js`; scroll and logo animations are in `style.css`. "Pause motion" stops the video, background and logo shine. Visitors whose device asks for less motion start with it off.
- The property guide's questions and answers are the `STEPS` list in `home.js`.
- The checklist and guide save nothing, because a computer may be shared.
- The enquiry form opens the visitor's own email app. Nothing is sent by the site itself.

## Pages

- `index.html`: home. `services.html`: the five services in detail. `privacy.html`: privacy notice. `404.html`: shown for broken links.
- The header and footer are repeated in each page, so change them in all four.
- `404.html` has `<base href="/bbcm-website/">`. Change it to `/` if the site moves to its own domain, and update the `chedevs1111.github.io` addresses in the page heads.
- Legal wording was checked in December 2026 against the Divorce Act and the Justice Department's divorce, maintenance and domestic violence pages. The notes on pensions (GD v Minister of Home Affairs, October 2026) and foreign marriages (N.P. v Minister of Justice, [2026] ZAWCHC 343) come from published summaries, not the judgments. An attorney should review all of it.
