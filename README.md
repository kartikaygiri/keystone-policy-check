# Keystone

**Checks an issued insurance policy against the quote, and shows you the exact line that changed.**

**[Try it live](https://keystone-policy-check.vercel.app)**

![The quote and the issued policy side by side, with the six changed lines marked](docs/screenshot.png)

## The problem

A business agrees to a quote. Later the real policy arrives as a long document, and it doesn't always match. In the sample account here, the quote promises $1,000,000 of water damage cover. One sentence on page 5 of the policy cuts it to $250,000.

Somebody at the insurance agency has to catch that by reading. Keystone does the first pass.

## What it does

1. You add the issued policy as a PDF, plus the quote, last year's policy, or both.
2. It compares limits, sublimits, deductibles, coinsurance, valuation, premium, dates, locations, the named insured, and form numbers with their edition dates.
3. It lists each difference with its page and highlights the line.
4. You decide on each one: ask the carrier, accepted, or not an issue.
5. It writes the email to the carrier, a note for the client and a record for the file.

Your files are read in your browser and are never uploaded. There is no server, no account and no AI model. The rules are in [`src/engine.js`](src/engine.js), so the same documents always give the same result.

## Try it

Use the [live site](https://keystone-policy-check.vercel.app), or run it yourself:

```
npm install
npm run dev
```

It opens with a made-up account already checked. There are two samples: a cabinet maker with a tidy policy, and a homeowners association laid out the way real insurers do it. All six PDFs are in [`public/samples`](public/samples) if you want to upload them yourself.

![A finding, with the exact line marked on the page](docs/finding.png)

## How it works

| Step | Where | What happens |
|---|---|---|
| Read | `readPage` in [`src/engine.js`](src/engine.js) | PDF.js gives loose bits of text with positions. These are joined into lines. |
| Understand | `readDoc` | Lines become terms, such as "building limit, location 1, $2,400,000", each with its page. |
| Compare | `compare` | Terms are matched across documents and sorted into resolve, confirm or note. |
| Show | [`src/App.jsx`](src/App.jsx) | The findings, the marked page and the three documents to send. |

The interface is React with [Astryx](https://github.com/meta/astryx), Meta's open-source design system, and a custom theme in [`src/theme`](src/theme). The colours come from old multi-part insurance forms: yellow is always the quote, white the issued policy, pink last year's policy.

## Privacy

There is no server. The site's security headers also stop the page from sending data anywhere else, and fonts are served from the site itself. Saved checks stay in your browser until you delete them.

## Limits

- **Only lightly tested on real policies.** It has been run on two real, publicly posted policies from different insurers (40 and 96 pages). Each was compared with an altered copy of itself, with eight planted differences in total; it found all eight and raised no false alarms. It has not yet been tried on a real quote with the policy that followed it, and other insurers' layouts may be read wrongly. Those two policies are not in this repository, because they name real organisations and contain copyrighted wording.
- **Scanned PDFs don't work**, because they contain no text.
- **Wording changes without a number are not compared.** Read any new endorsement yourself.
- **Unusual layouts can hide a term.** Keystone lists dollar amounts it could not place.
- **It isn't coverage advice.** A licensed person should confirm every point.

## Tests

```
npm test
```

The tests draw PDFs, read them back the way an upload is read, change one thing at a time and check that it is caught.

## Built by

[Kartikay Giri](https://www.linkedin.com/in/kartikay-giri-144663262), working with Claude as the coding assistant.

[MIT licence](LICENSE).
