// Supabase Edge Function: supabase/functions/vyro-api/index.ts
// Required Edge Function secrets: GEMINI_API_KEY and FAL_KEY.
// Supabase supplies SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Please sign in first." }, 401);

    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabase = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) return json({ error: "Your session is invalid. Please sign in again." }, 401);

    const body = await req.json();
    const action = String(body.action || "");

    if (action === "chat") {
      const apiKey = Deno.env.get("GEMINI_API_KEY");
      if (!apiKey) return json({ error: "GEMINI_API_KEY is missing from Supabase Edge Function secrets." }, 500);
      const message = String(body.message || "").trim();
      if (!message || message.length > 8000) return json({ error: "Enter a message under 8,000 characters." }, 400);
      const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + encodeURIComponent(apiKey), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: message }] }] }),
      });
      const result = await response.json();
      if (!response.ok) return json({ error: result.error?.message || "Gemini request failed." }, 502);
      const text = result.candidates?.[0]?.content?.parts?.map((p: {text?: string}) => p.text || "").join("") || "";
      return json({ text });
    }

    if (action === "generate") {
      const falKey = Deno.env.get("FAL_KEY");
      if (!falKey) return json({ error: "FAL_KEY is missing from Supabase Edge Function secrets." }, 500);
      const prompt = String(body.prompt || "").trim();
      const mediaType = body.mediaType === "image" ? "image" : "text";
      const duration = Number(body.duration) === 10 ? "10" : "5";
      if (!prompt || prompt.length > 3000) return json({ error: "Enter a prompt under 3,000 characters." }, 400);

      const endpoint = mediaType === "image"
        ? "https://queue.fal.run/fal-ai/wan/v2.2-a14b/image-to-video"
        : "https://queue.fal.run/fal-ai/wan/v2.2-a14b/text-to-video";
      const input: Record<string, unknown> = {
        prompt: `${prompt}. ${String(body.style || "cinematic")} visual style.`,
        num_frames: duration === "10" ?  animateFrames(10) : animateFrames(5),
      };
      if (mediaType === "image") {
        const b64 = String(body.image_base64 || "");
        if (!b64 || b64.length > 12_000_000) return json({ error: "A valid reference image under 8 MB is required." }, 400);
        input.image_url = `data:image/jpeg;base64,${b64}`;
      }

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { Authorization: `Key ${falKey}`, "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const result = await response.json();
      if (!response.ok) return json({ error: result.detail || result.message || "Video provider rejected the request." }, 502);
      const requestId = result.request_id;
      if (!requestId) return json({ error: "Video provider did not return a request ID." }, 502);
      return json({
        request_id: requestId,
        model: mediaType === "image" ? "image-to-video" : "text-to-video",
        status: "queued",
      });
    }

    if (action === "status") {
      const falKey = Deno.env.get("FAL_KEY");
      if (!falKey) return json({ error: "FAL_KEY is missing from Supabase Edge Function secrets." }, 500);
      const requestId = String(body.request_id || "");
      if (!/^[a-zA-Z0-9_-]+$/.test(requestId)) return json({ error: "Invalid request ID." }, 400);
      // The model endpoint is the text-to-video endpoint for status. fal queue status/result
      // endpoints are shared by the corresponding model family.
      const model = body.model === "image-to-video" ? "image-to-video" : "text-to-video";
      const base = "https://queue.fal.run/fal-ai/wan/v2.2-a14b/" + model + "/requests/" + encodeURIComponent(requestId);
      const statusRes = await fetch(base + "/status", { headers: { Authorization: `Key ${falKey}` } });
      const statusData = await statusRes.json();
      if (!statusRes.ok) return json({ error: statusData.detail || "Could not read generation status." }, 502);
      if (statusData.status !== "COMPLETED") return json({ status: String(statusData.status || "IN_PROGRESS").toLowerCase() });
      const resultRes = await fetch(base, { headers: { Authorization: `Key ${falKey}` } });
      const resultData = await resultRes.json();
      if (!resultRes.ok) return json({ error: "Video completed but its result could not be retrieved." }, 502);
      const videoUrl = resultData.video?.url || resultData.video_url || resultData.output?.video?.url;
      if (!videoUrl) return json({ error: "The provider completed the job but returned no video URL." }, 502);
      return json({ status: "completed", video_url: videoUrl });
    }

    return json({ error: "Unknown action. Use chat, generate, or status." }, 400);
  } catch (error) {
    console.error(error);
    return json({ error: error instanceof Error ? error.message : "Unexpected server error." }, 500);
  }
});

// WAN commonly accepts a frame count rather than seconds; keep this helper explicit.
function animateFrames(seconds: number): number {
  return seconds * 16;
}
