# BBCM Legal website

Live: https://chedevs1111.github.io/bbcm-website/

Plain HTML, CSS and JavaScript. No build step: edit a file, push to `main`, and GitHub Pages updates.

- **Contact details:** in the `contact` section of `index.html`. The phone number is also in the hero button and the page description.
- **Logos:** six variations in `logos/`, compared at `/logos/`. `tools/make-logos.py` redraws them all, and also writes the animated Pillars logo into the header of `index.html`.

Video and photos are from Pexels (free licence): video 8061667; photos 8152739, 6077964, 8152733, 8729948, 41307881, 7875834. They show models, not staff. The Pexels licence does not allow them to be used in a logo or trade mark.

After changing `style.css` or `site.js`, raise the `?v=` number in `index.html` so returning visitors get the new file.

## Moving parts and tools

- The gold-line background is drawn by `site.js`; scroll and logo animations are in `style.css`. "Pause motion" stops the video, background and logo shine. Visitors whose device asks for less motion start with it off.
- The property guide's questions and answers are the `STEPS` list in `site.js`.
- The checklist and guide save nothing, because a computer may be shared.
- The enquiry form opens the visitor's own email app. Nothing is sent by the site itself.
