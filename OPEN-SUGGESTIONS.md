# Open suggestions from a stakeholder review

A Stakeholder Intelligence case reviewed this lab on 27 November 2026 at commit `91e33a9`.
The case record is `cases/boundary-sky/REPORT.md` in the `stakeholder-intelligence` repository (private).
These are suggestions. The lab owner decides. Checked 29 November 2026 at `81c5eb2`: none was in the build then.

None open. All three were adopted on 4 December 2026, in pull request #35 (the merge commit is the one
that introduced this paragraph on `master`):

- **Planet Nine cue: adopted.** Its label reads "Planet Nine (hypothetical · representative 2021 fit)",
  from a `cue` field in `data/bodies.json`; checked whole and inside a 360 px wide screen.
- **Name what PASS checks: adopted.** The status line says "orbit math PASS (… orbits …)".
- **Fallback when the graphics library cannot load: adopted.** With three.js blocked, a box says the 3D
  sky could not start and why, and links the Borisov and Moon experiments, which work without it. It
  appears as soon as the browser reports the failed load, and after 15 s at the latest.

When one of these is adopted or declined, say so here with the date and commit, and remove it from the list.
