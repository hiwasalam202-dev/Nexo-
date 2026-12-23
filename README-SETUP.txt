VYRO AI — Website rebuild

FILES
- index.html: complete responsive website frontend.
- supabase/functions/vyro-api/index.ts: server-side API for Gemini chat and fal video generation.

IMPORTANT
This package does not contain your private API keys. Never put Gemini, fal, or Supabase service-role keys in index.html or a public GitHub repository.

1) Frontend configuration
Open index.html and replace:
- https://YOUR_PROJECT.supabase.co
- YOUR_SUPABASE_PUBLISHABLE_KEY
with your Supabase Project URL and publishable/anon key.

2) Edge Function
Deploy supabase/functions/vyro-api/index.ts as the Supabase Edge Function named vyro-api.
In Supabase Dashboard > Edge Functions > Secrets, add:
- GEMINI_API_KEY
- FAL_KEY
Supabase provides its own SUPABASE_URL and SUPABASE_ANON_KEY to Edge Functions.

3) Database
This frontend expects the existing tables:
- creations (for Library)
- community_posts (for Community)
The website's generate/chat endpoints require a signed-in Supabase user.
If your existing schema uses different column names, adjust the frontend query/insert accordingly.

4) Deployment
For a simple static host, publish this index.html as the site root.
For GitHub Pages in a project repository, GitHub Pages must publish the root folder or a deployment artifact containing index.html.

LIMITS / NOTES
- AI generation uses paid third-party services and may incur charges. Check provider pricing and involve a parent/guardian before enabling paid billing.
- Video provider model inputs can change; check the selected fal model's current API schema if the provider rejects a request.
- The Edge Function keeps provider keys server-side. Do not expose them in browser code.
