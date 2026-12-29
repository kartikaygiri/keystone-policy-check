# Contributing

The most useful thing you can send is a layout Keystone reads wrongly.

**Never post a real client's policy.** Remove names, addresses and policy numbers first, or describe the layout in words.

1. Open an issue with what the document says, what Keystone reported and what you expected.
2. For a fix, add a test to `test/keystone.test.js` that fails without it.
3. Run `npm install`, then `npm test`.

Most reading rules are in the `CONCEPTS` and `FORMS` tables near the top of `src/engine.js`, so many fixes are one line.
