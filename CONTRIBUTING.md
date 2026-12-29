# Contributing

The most useful thing you can send is a layout Keystone reads wrongly.

**Never post a real client's policy.** Remove names, addresses and policy numbers first, or describe the layout in words.

1. Open an issue with what the document says, what Keystone reported and what you expected.
2. For a fix, add a test to `test/keystone.test.js` that fails without it.
3. Run `npm test`. There is nothing to install.

Most reading rules are in the `CONCEPTS` and `FORMS` tables near the top of `engine.js`, so many fixes are one line.
