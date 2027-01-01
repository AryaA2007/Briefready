# Testing

## Automated tests
```powershell
cd backend
python -m pytest
```
26 tests pass (AI simulated). They cover quote matching, commitment wording, risk scores, adaptive questions, readiness, done criteria, the fallback and the API.

## Browser test
The main journey was run in Chromium with simulated AI responses: example request, editing, copying, comparing options, accepting a reply, changing an answer, scope changes, several projects side by side, two tabs, refresh, back button, deleting data, the AI-limit fallback and screens from 320 to 1440 px wide.

## Live AI
- One small live Gemini call succeeded during the first build.
- `python tests/eval_samples.py` (from `backend`) runs ten sample requests against the live AI. _Not run yet. Add the real result here._

## Bugs found and fixed
| Bug | Fix |
|---|---|
| Follow-up answers in the same client reply were dropped, so ordering never became Ready | Follow-up questions are now matched too |
| With the live AI, a reply's main answer could be missed and its follow-up answers were hidden, so ordering stayed Blocked | The code also looks for an option the client named word for word, and accepted answers are always shown |
| With the live AI, "simple" could hide inside a confirmed point | The code now flags every vague word the AI leaves out |
| Fast typing in the brief could lose letters | Edits are saved once, and late server responses are ignored |
| A value the user changed still looked confirmed by the client | It now says "Confirmed by user" |
| "No online payments" still led to a payment question | Excluded phrases no longer trigger questions |
| "Facebook" triggered a booking question | Keywords match whole words only |
| A bakery site was asked about ordering when none was mentioned | "Bakery" and "menu" no longer trigger it |
| A removed item without an id was marked accepted but stayed | It is matched by title, or the user is told |
| The AI time limit was defined but never applied | It is now passed to the Gemini client |
| Removing a page still left its question open | Excluded items no longer trigger questions |
| Prices could be hidden as phone numbers | Only 10 to 15 digit numbers are hidden |
| "Bakery website" got ordering criteria | The title now decides the template |
