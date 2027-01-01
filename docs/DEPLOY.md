# Deploy to Vercel

`vercel.json` deploys `frontend` and `backend` as two Vercel Services in one project with one link. Requests to `/api/*` go to the backend and everything else goes to the frontend. Services is a beta feature, available on all plans.

1. Push the repository to GitHub. Check that `.env` is not in it.
2. In Vercel, choose **Add New → Project** and import the repository. Keep the root directory as the main folder.
3. Under **Environment Variables**, add `GEMINI_API_KEY`, and `GEMINI_MODEL` set to `gemini-3.5-flash-lite`.
4. Deploy.
5. Open `/api/health`. It should show `"status": "ok"` and `"ai_configured": true`.
6. Open the site in a private window and try the example.
