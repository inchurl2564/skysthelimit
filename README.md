# Bit Part

**There are only small parts.**

A new radio play every night at nine, performed by strangers. Each of them was sent one line that morning:
no title, no plot, no idea who they are. Nobody in the cast knows what the play is until it goes out, with
all of them in it.

This is a clickable prototype you can really use: record a line, join, and hear a finished play with your voice in it.

## Run it

Open `index.html` in a browser, or put the folder on any static host. There is nothing to install or build.
Browsers are happiest about microphones on `https://` or `localhost`.

**The two-minute tour:** Take today's line → record it (or send a stand-in) → put your name on the bill →
Skip to nine o'clock → Curtain up. The **My line** button jumps to just before you speak. Afterwards, **Wake up tomorrow**
moves to the next day and the next play.

**With people in the room:** open **Table read**, add names, and pass one phone around. Everyone records in secret,
then you all listen.

## The three plays

| | Kind | Strangers | Story |
| --- | --- | --- | --- |
| *Any Other Business* | Comedy | 25 | A council has had one item left on its agenda for eleven years |
| *Lost Property* | Ghost story, of sorts | 14 | People ring a railway office all night to ask after what they have lost |
| *Two Bits* | Thriller | 17 | Something is knocking its way down an apartment building toward the man on the front desk |

The rule of the form: one resident actor holds the play together, and nobody else gets a second line.
Lines are written to mean one thing alone and another in place.

## How it makes money

| Seat | Price | Gets |
| --- | --- | --- |
| House | Free, with a sponsor | Every show, one free line, and a call when a performer drops out |
| Company | $6 a month | A line every day, the tapes, the whole archive, no sponsor |
| Troupe | $18 a month | Company for up to eight, cast together, plus table reads |

- People record **before** they sign up. By the time the form asks for a name, they have something at stake.
- One script serves everybody. Ten thousand members means 400 stagings of the same 25-part play, not 400 scripts.
- Every performer has a reason to bring listeners: they are in it.
- The prices are a starting guess, not tested.

## What is real and what is staged

Real: recording, trimming and levelling, the live mix (telephone, room and dry channels), cue lights,
retiming the play around your delivery, the sponsor for free seats, the bill (PNG), the tape (WAV), the calendar
file, table reads, and saved history.

Staged: the rest of the cast are synthetic voices with made-up names and towns, and the sponsor is made up. There is no server,
so no email is sent, no payment is taken, nothing leaves the browser, and shows are not shared between people. Every seat is unlocked.

To launch it for real, it needs: accounts and payments, storage for takes, a check that each take matches its line
(speech to text, then a person for anything doubtful), the 8 pm hand-off of empty parts, a synchronised 9 pm stream,
consent and deletion for voices, and a trademark check on the name.

## Files

- `js/plays.js`: every word of every play, with directions, timing and sounds. Start here to write a new one
- `js/engine.js`: recording, the mixer, the timeline and the tape
- `js/app.js`: the pages
- `css/style.css`: the look
- `audio/`: voices and sounds, built by the script below
- `tools/build_audio.py`: voices the scripts and synthesises every sound, geese included. Instructions are at the top
- `fonts/`: Courier Prime and Schibsted Grotesk, under the SIL Open Font License

Stand-in voices were made with [Kokoro](https://github.com/thewh1teagle/kokoro-onnx).
