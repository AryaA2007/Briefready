# Gargi: rules, testing and documentation

## Your files
- `backend/briefready/engine.py`: risk scores, which questions to ask, readiness and "done" points.
- `backend/briefready/knowledge_base.json`: the questions, answer options and ratings.
- `backend/tests/test_pipeline.py`: the automatic tests. They need no Gemini key.
- `README.md` and `docs/TESTING.md`: our documentation.

## Your tasks
1. From `backend`, run `python -m pytest`. All 26 tests should pass.
2. Add two or three new questions to the knowledge base, with a test for each.
3. Ask 3 to 5 real people to try the site. Write their real feedback in the README.
4. Add every bug you find, and its fix, to `docs/TESTING.md`.

## Questions judges may ask you
- How is risk calculated? 0.4 × function + 0.3 × dependencies + 0.3 × rework, each rated 1 to 5. The weights are our first estimates.
- What do the statuses mean? Ready: nothing open. Partial: details open. Blocked: an open decision stops work.
- What is an adaptive question? If the client says "WhatsApp", cart and payment questions are skipped.

## Put the app together
These are only your files. The app runs when all four folders are combined:
1. Make one empty folder called `briefready`.
2. Copy the contents of all four member folders into it. Choose "merge" if Windows asks. Leave out the `START-HERE` files.
3. Follow "Run it locally" in `README.md`.

To use the real AI, copy `.env.example` to `.env` and add your own free Gemini key from aistudio.google.com/apikey. Never share or upload `.env`.

## Rules for everyone
- This starting code was made with AI help (Claude and Google Antigravity), and our README says so.
- Read your files and change them yourself. Commit what you really did, from your own GitHub account.
- In the README, write only your own real contribution. Judges can ask you to explain it.
