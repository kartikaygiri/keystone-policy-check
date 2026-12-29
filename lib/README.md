# Third-party files

These are unmodified copies of other projects. They keep their own licences, not this repo's.

| File | Project | Version | Licence |
|---|---|---|---|
| `pdf.min.js`, `pdf.worker.min.js` | [PDF.js](https://github.com/mozilla/pdf.js) | 3.11.174 | Apache 2.0 |
| `jspdf.umd.min.js` | [jsPDF](https://github.com/parallax/jsPDF) | 2.5.1 | MIT |

PDF.js before 4.2.67 has a known flaw (CVE-2024-4367) in which a crafted font can run code. Keystone opens every file with `isEvalSupported: false`, which is the documented mitigation. Keep that setting if you change how files are read, or upgrade PDF.js.

jsPDF is only used to draw the sample documents.
