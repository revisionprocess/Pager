# Page

Build a simple mobile website on your phone. The page is a grid **4 squares wide and as tall as you like**; everything on it is a block you drag, resize and restyle with your thumb. Part digital business card, part tiny personal site.

**Open it:** https://revisionprocess.github.io/mobile-grid-website-builder/

## Using it

- **Tap** a block to select it, tap again to edit. **Hold for most of a second** to pick it up, drag the blue dot to resize.
- **Tap an empty square** to add something there.
- **Plus signs** are places to add anything: tap one and pick what goes there. Visitors never see the empty ones.
- Top left is your logo or profile photo (2 squares wide). Top right is a phone square, an email square and a wide links button, each with its own colors (all under **Links**, then **Edit**). Any of the three can be switched off; A “Wide logo” is cropped to 4 squares wide and 2 tall, and the buttons move below it in one row.
- The **links button** opens a list that is always in this order, leaving out anything empty: location, social media, link A, link B, link C.
- **Events** are added by tapping days on a month view that only you see. Visitors get a list in date order, and tap an event to read its description. Buttons can link to Calendly and Google Calendar.
- **Charts** come as bars, columns, a line or a donut.
- Pages start with a full-width **call to action** button, for a Google review link, a booking page or anything else. It shows to visitors once it has a link.
- Below it is a **footer**, words only, which starts as “The end”. Both are edited, or switched off on their own or together, under **Footer**.
- Blocks: title / heading / body text, photo (1×1 icon up to edge-to-edge), video (a clip up to 25 MB, or a YouTube or Vimeo link), gallery, slideshow, button, list, accordion, menu with prices, events, chart, icon, divider (color and thickness).
- **Style** has 8 looks (2 white, 2 dark, 4 colored) plus fonts, colors, fades, corners, spacing and a background photo with an adjustable color overlay. The overlay sits between the photo and everything on the page. Text and elements switch between dark and light when the background would hide them.
- Drag the dashed **Page ends here** line to set how long the page is, right up to the last thing on it. Plus signs left below the line are cleared, and open space above it offers a place to tap and add something.
- Every new page starts from the same business card, named Page 01, Page 02 and so on. Its last row is a faint title and icon to fill in or delete.
- Sites save by themselves in the browser on that device.

## Publishing a site

| Save as | What it is | Good to know |
|---|---|---|
| PDF | One page with sharp photos and working links | Everything is written out in full: contact details, accordions, menu descriptions |
| HTML | One `.html` file with sharp photos | Links list and accordions work even where scripts are blocked. Linked videos play inside the page once it is on a website; opened as a file, they open YouTube or Vimeo. Host it anywhere |
| Project file | One `.page` file, the editable original | Open it on any device: tap the site's name, then **Open a project** |

Links and files made by earlier releases, when the app was called Fourby, still open.

For a short permanent address, put a saved file in this repo as `sites/<name>/index.html`; it appears at `…/mobile-grid-website-builder/sites/<name>/`.

## How it's built

Plain HTML, CSS and JavaScript. No build step, no server, no dependencies.

| File | Job |
|---|---|
| `js/layout.js` | Grid engine: moving, resizing, making room |
| `js/model.js` | Block types, themes, and cleaning of untrusted data |
| `js/render.js` + `css/site.css` | Turns a site into HTML; shared by editor, visitors and saved files |
| `js/runtime.js` | Menu, slideshow and photo viewer on finished sites |
| `js/app.js`, `js/ui.js`, `css/app.css` | The editor |
| `js/share.js`, `js/pdf.js`, `js/images.js`, `js/store.js` | Saved files, PDF, photo shrinking, saving |
| `js/version.js`, `tools/stamp.mjs` | Keeps phones on the newest release |

Run it: `python3 -m http.server 8123`, then open http://localhost:8123

Test it: `node --test tests/*.test.mjs` for the core, and `node tests/phone.e2e.cjs` (needs Playwright and the server above) for a full run on an emulated phone (set `PART` to `journey`, `page`, `features` or `blocks` to run one part).

Pushing to `main` publishes: a workflow runs the core tests, stamps the files with a version (shown under My pages) and copies them to `gh-pages`. Don't edit `gh-pages` by hand.

Icons are from [Lucide](https://lucide.dev) (ISC License).
