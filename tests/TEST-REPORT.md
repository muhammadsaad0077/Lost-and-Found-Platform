# Test report

Command: `npm test`
Result: 28 tests passed, 0 failed.

## Unit
- MatchPolicy bands, including 8.01, 8, 5, and 4.99.
- A batch with two scores above 8 goes to review.
- A single score above 8 reunites only that pair.
- Parser accepts fenced JSON and clamps out-of-range scores.
- The prompt contains both reports and excludes the private hint and email.
- Only one image is chosen, and a private URL is not sent to Gemini.
- Vision failure falls back to text. A missing key throws and invents no score.
- The legacy matcher still returns 10 for identical titles that disagree on category.
- The live matching service does not import that legacy file.

## Integration
- Registration ignores a requested admin role.
- Score 9.2 marks the lost report found and stores both notices.
- Score 8 waits. Score 4.99 changes nothing.
- Two scores of 9 do not reunite automatically.
- One score of 9.4 beside a score of 3 reunites only the high pair.
- A thrown comparison leaves both reports unchanged and marks the run failed.
- A person is not compared with their own report.
- Another person cannot edit the report. The public page hides the private hint. The owner can see it.
- A future date and an anonymous post are refused.
- A moderator can reject a score of 6.5, which returns the report to open, and can approve another, which reunites it.
- A JPEG upload offers exactly one local image URL to the model.

## System checks on the running application
- Home, browse filter, item page, scoring page, and the mobile menu were exercised in a browser.
- Signing in, filing a valid report, filing an invalid report, and reading the moderator queue were exercised against the API.
- With no Gemini key, the new report stayed open and the message said the comparison service did not return a score.

## Not automated
A live call to Gemini needs the group's API key. The request shape is tested with a fake HTTP client. After you add the key, file the sample wallet pair and confirm the score on the moderator or lumen screen.
