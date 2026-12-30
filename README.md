# Pocket Toolbox

42 unit converters, encoders, decoders and text tools in one installable web app, in 49 languages. It works with no connection; only updating exchange rates needs one. What you type never leaves the device and is never stored.

## Put it on GitHub Pages

1. Create an empty repository on GitHub, for example `pocket-toolbox`.
2. In this folder:
   ```sh
   git remote add origin https://github.com/YOUR-NAME/pocket-toolbox.git
   git push -u origin main
   ```
3. In the repository, open **Settings > Pages** and set **Source** to **GitHub Actions**.
4. Open the **Actions** tab and run **Test and deploy** once (the first push may have failed because Pages was still off).

The address is `https://YOUR-NAME.github.io/pocket-toolbox/`. Every later push to `main` runs the tests and deploys, and installed copies offer the update if the app's files changed.

## Install it on a phone or computer

Open the address and tap **Add to your screen as an app** for steps that match your device. The same guide is in the panel behind "Saved offline". In short:

- **iPhone or iPad:** in Safari, tap the page menu, then Share > Add to Home Screen, keep "Open as Web App" on, and tap Add.
- **Android:** in Chrome, tap More > Install and create shortcut > Install.
- **Mac:** in Safari, choose File > Add to Dock (macOS Sonoma 14 or later).
- **Windows, or Chrome on any computer:** More > Cast, save, and share > Install page as app.

Then open the new icon once while online and wait for "Saved offline" at the top. Tap that to see exactly what is saved, or to save again. With no connection it reads "Offline mode".

The steps live in `site/js/install.js`, for when browsers move their menus again.

## Work on it

```sh
npm start             # preview at http://localhost:8080/sub/
npm test              # logic tests, nothing to install (Node 22+)
npm install && npx playwright install chromium
npm run test:browser  # the real app with the network off
```

The box on the home page is `site/js/ask/`: one function, `ask(text)`, that returns the answer or says why there isn't one. Its tests in `tests/ask.test.js` follow the acceptance cases of the 3.0 requirements.

To add a tool, write an object with `id`, `name`, `category`, `keywords`, `fields` and `run`, and add it to a list in `site/js/tools/`. The page, search and language switch pick it up. A new file must also be listed in `site/sw.js`; a test checks that.

### Exchange rates

The rates are the blended reference rates of [Frankfurter](https://frankfurter.dev), which collects them from central banks. **Test and deploy** also runs every day at 16:17 UTC: `scripts/fetch-rates.js` gets the new rates and checks them, and the site is deployed again with a new `rates.json`. If they can't be fetched, or one of the main ones is missing or moved more than 15%, the run fails and the site stays as it is. To accept a jump that is real, run the workflow by hand with **Accept exchange rates that moved more than 15%**.

One of the ten main currencies (`CORE` in `site/js/rates.js`) going missing or wrong stops the update. Trouble with any other only affects that one: it keeps its last rate and date for up to 14 days.

`rates.json` is not on `main`. The last good one is on the `rates` branch, which the workflow makes by itself. The version of the app comes from its files without `rates.json` (`scripts/stamp-version.js`), so new rates never show up as a new version. For a preview with real rates, run `node scripts/fetch-rates.js` first.

`site/js/rates.js` reads the rates and keeps them on the device. It asks for the whole table, never for what someone typed. To serve them from elsewhere, change the address and the interval in `SOURCE` there; if it is another site, also add that site to the Content-Security-Policy in `index.html` as `connect-src 'self' https://…`.

### Versions

V3.5.3 reads mil, dots and spaces between thousands by the language on screen, adds mil as a thickness, and says so when two units don’t fit together. V3.5.2 reads 11M AUD, 5 million gallons and 1100万澳元 (`site/js/ask/shorthand.js`). V3.5.1 puts separators in large numbers and shortens them on the tape. V3.5 adds 21 currencies, reads misspelled units (`site/js/ask/typos.js`) and lists the usual targets for a question that ends in “to”. V3.4 converts money, with exchange rates that are updated daily and kept for use offline. Its drop-down lists are the app's own instead of the browser's. V3.3 orders the conversions of a bare number by how well the number suits each unit; the points are in `site/js/ask/unit-odds.js`, and `node scripts/compare-order.js` compares them with the fixed order. V3.2.3 takes the ruler setup out again, and pulls the tape to the first conversion of a bare number. V3.2.2 drops the row of suggestions under the box and lists what an unclear unit could mean under the answer, and shows every tool on the home page, in parts that line up. V3.2.1 answers bare numbers and fractions, adds torque, flow, density, sums of lengths and unit prices, and sizes the ruler on the home page by the kind of device. V3.2 turns the home page into a unit converter: inch fractions, ruler marks, sizes multiplied, and a tip that shows how to test it offline. V3.1 is a round of fixes on top of V3: going back restores the page, the box has a clear button, answers show a copy icon, groups of tools fold on phones. V3 makes the box on the home page understand everyday questions: sums, tips, cups of flour, times in other cities and Chinese numbers. V2 is the redesign built around a draggable tape; V1 is the design before it. V2, V3, V3.1, V3.2, V3.2.1, V3.2.2, V3.2.3, V3.3 and V3.4 each went in as one merge commit. To take out V3.4 and keep the history (undo the older ones only after that, newest first):

```sh
git revert -m 1 $(git log --merges --grep='^V3.5.3:' --format=%H -1)
git push
```

### Languages

English and Chinese are written beside the code as `L(en, zh)` and cover everything. The other 47 each have a file in `site/js/lang/`, keyed by the English text. Unit and weekday names come from the browser. Text with no translation shows in English: mainly error messages, tool notes, some option names and the install guide. To correct a translation, edit that language's file; to translate more, add the same key to every file (a test checks they match). `node scripts/check-header.js` lists status texts too long for a phone's header.

The typeface is Barlow Semi Condensed (SIL Open Font License, in `site/fonts/OFL.txt`).
