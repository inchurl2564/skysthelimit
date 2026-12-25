# The Obitual

News of the recently over. A newspaper that prints straight-faced obituaries for fads, memes, apps, gadgets and slang, and corrections for the things everybody gets wrong.

It buries things, never people. The facts are true even when the tone is ridiculous.

## Run it

Open `index.html`, or serve the folder from any static host. There is no build step and there are no dependencies. Saving clippings needs a web address (`python3 -m http.server`), not a file opened from a folder.

## What is in it

- **Obituaries.** 18 of them, newest first, from Ask Jeeves (May 2026) to planking. Each has a portrait, a facts box, a chart of real Wikipedia readership, a guest book, and a deceased who should not be prodded.
- **Obit Player.** Every obituary read aloud.
- **We regret the errors.** 22 corrections with sources. Mark the ones you have repeated and save a formal apology.
- **On life support.** Things that might go next, with a pulse and a vote.
- **The Obituarium.** Everyone laid out by the years they had.
- **Write a death notice.** Make your own and save it as a picture to share.

## What is real and what is staged

| Real | Staged |
| --- | --- |
| Dates, figures and quotations in obituaries and corrections, each linked to a main source | The advertisers, who are invented and always labeled |
| Readership charts, from Wikimedia's public pageview records | The narrators, who are synthetic voices |
| Saving clippings and apologies | Votes, guest books, notices and the email sign-up, which stay in your own browser |

Companies and products die on their official dates. Crazes are pronounced when readership of their Wikipedia article falls below a tenth of its peak month and stays there. The ones that peaked before that record begins (July 2015) are the paper's best estimate.

## How it earns

Free to read, paid for by sponsors: one per obituary, one per morning email, one for the year-end *In Memoriam* edition. Later, a book, a live reading, and trend reports drawn from votes and notices in totals only.

## Before a real launch

- Check the name for trademarks. This has not been done.
- A small server for shared votes, guest books and the email list, with moderation. The first rule for moderators: no people.
- An editor to check facts on every new piece, and permission-free pictures only, as now.

## Files

- `js/content.js`: every word that is printed. Add an obituary here.
- `js/app.js`, `css/style.css`: the paper itself.
- `js/vitals.js`: made by `python3 tools/build_vitals.py`. Run it once a month.
- `img/`: made by `tools/portraits.py`, which models each subject in 3D and engraves it.
- `audio/`, `js/lengths.js`: made by `tools/build_audio.py` with the open Kokoro voices.
- `fonts/`: Newsreader for everything, Libre Caslon Display for the nameplate, under the Open Font License.

The earlier prototype, Bit Part, is on the `bit-part` branch.
