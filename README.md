# Keystone

**Checks an issued insurance policy against the quote, and shows you the exact line that changed.**

**[Try it live](https://keystone-policy-check.vercel.app)**

![Keystone finding a water damage limit cut from $1,000,000 to $250,000](docs/screenshot.png)

## The problem

A business agrees to a quote. Later the real policy arrives as a long document, and it doesn't always match. In the sample account here, the quote promises $1,000,000 of water damage cover. One sentence on page 5 of the policy cuts it to $250,000.

Somebody at the insurance agency has to catch that by reading. Keystone does the first pass.

## What it does

1. You add the issued policy as a PDF, plus the quote, last year's policy, or both.
2. It compares limits, sublimits, deductibles, coinsurance, valuation, premium, dates, locations, the named insured, and form numbers with their edition dates.
3. It lists each difference with its page and highlights the line.
4. You decide on each one: ask the carrier, accepted, or not an issue.
5. It writes the email to the carrier, a note for the client and a record for the file.

Your files are read in your browser and are never uploaded. There is no server, no account and no AI model. The rules are in [`engine.js`](engine.js), so the same documents always give the same result. (`app.js` also holds an optional step that asks Claude to read the wording. It only appears when the page runs inside Claude, never on the public site.)

## Try it

Use the [live site](https://keystone-policy-check.vercel.app), or run it yourself with any web server:

```
npm start        # then visit http://localhost:8080
```

It opens with a made-up account already checked. The same three PDFs are in [`samples/`](samples) if you want to upload them yourself.

## How it works

| Step | Where | What happens |
|---|---|---|
| Read | `readPage` | PDF.js gives loose bits of text with positions. These are joined into lines. |
| Understand | `readDoc` | Lines become terms, such as "building limit, location 1, $2,400,000", each with its page. |
| Compare | `compare` | Terms are matched across documents and sorted into resolve, confirm or note. |
| Show | `app.js` | The findings, the highlighted page and the three documents to send. |

## Limits

- **Not proven on real policies yet.** It has been tested on made-up accounts only.
- **Scanned PDFs don't work**, because they contain no text.
- **Wording changes without a number are not compared.** Read any new endorsement yourself.
- **Unusual layouts can hide a term.** Keystone lists dollar amounts it could not place.
- **It isn't coverage advice.** A licensed person should confirm every point.

## Tests

```
npm test
```

The tests draw real PDFs, read them back the way an upload is read, change one thing at a time and check that it is caught. No dependencies to install.

## Built by

[Kartikay Giri](https://www.linkedin.com/in/kartikay-giri-144663262), working with Claude as the coding assistant.

[MIT licence](LICENSE). The files in [`lib/`](lib) are third-party and keep their own licences.
