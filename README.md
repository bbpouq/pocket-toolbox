# Pocket Toolbox

41 unit converters, encoders, decoders and text tools in one installable web app. It works with no connection, in 49 languages. What you type never leaves the device and is never stored.

## Put it on GitHub Pages

1. Create an empty repository on GitHub, for example `pocket-toolbox`.
2. In this folder:
   ```sh
   git remote add origin https://github.com/YOUR-NAME/pocket-toolbox.git
   git push -u origin main
   ```
3. In the repository, open **Settings > Pages** and set **Source** to **GitHub Actions**.
4. Open the **Actions** tab and run **Test and deploy** once (the first push may have failed because Pages was still off).

The address is `https://YOUR-NAME.github.io/pocket-toolbox/`. Every later push to `main` runs the tests and deploys, and installed copies offer the update.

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

### Versions

V3.3 orders the conversions of a bare number by how well the number suits each unit; the points are in `site/js/ask/unit-odds.js`, and `node scripts/compare-order.js` compares them with the fixed order. V3.2.3 takes the ruler setup out again, and pulls the tape to the first conversion of a bare number. V3.2.2 drops the row of suggestions under the box and lists what an unclear unit could mean under the answer, and shows every tool on the home page, in parts that line up. V3.2.1 answers bare numbers and fractions, adds torque, flow, density, sums of lengths and unit prices, and sizes the ruler on the home page by the kind of device. V3.2 turns the home page into a unit converter: inch fractions, ruler marks, sizes multiplied, and a tip that shows how to test it offline. V3.1 is a round of fixes on top of V3: going back restores the page, the box has a clear button, answers show a copy icon, groups of tools fold on phones. V3 makes the box on the home page understand everyday questions: sums, tips, cups of flour, times in other cities and Chinese numbers. V2 is the redesign built around a draggable tape; V1 is the design before it. V2, V3, V3.1, V3.2, V3.2.1, V3.2.2, V3.2.3 and V3.3 each went in as one merge commit. To take out V3.3 and keep the history (undo the older ones only after that, newest first):

```sh
git revert -m 1 $(git log --merges --grep='^V3.3:' --format=%H -1)
git push
```

### Languages

English and Chinese are written beside the code as `L(en, zh)` and cover everything. The other 47 each have a file in `site/js/lang/`, keyed by the English text. Unit and weekday names come from the browser. Text with no translation shows in English: mainly error messages, tool notes, some option names and the install guide. To correct a translation, edit that language's file; to translate more, add the same key to every file (a test checks they match). `node scripts/check-header.js` lists status texts too long for a phone's header.

The typeface is Barlow Semi Condensed (SIL Open Font License, in `site/fonts/OFL.txt`).
