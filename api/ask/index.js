/**
 * Bosla AI — secure serverless AI proxy (Azure Functions)
 * --------------------------------------------------------
 * Hosted by Azure Static Web Apps at the same address as the site, under
 * /api/ask. It holds your AI key (as an application setting) so the key is
 * NEVER exposed in the website's code. The site POSTs { question, summary }
 * and gets back { answer }.
 *
 * Works with any OpenAI-compatible chat API. Defaults to Groq (free tier,
 * open-source Llama models). To switch provider, change the API_BASE and
 * MODEL application settings — no code change needed.
 *
 * Application settings to configure in the Azure portal:
 *   API_KEY   (required)  your model provider key — kept secret server-side
 *   API_BASE  (optional)  default: https://api.groq.com/openai/v1
 *   MODEL     (optional)  default: llama-3.3-70b-versatile
 */

module.exports = async function (context, req) {
  const reply = (status, obj) => {
    context.res = {
      status,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(obj),
    };
  };

  const body = req.body || {};
  const question = String(body.question || "").slice(0, 2000);
  const summary = String(body.summary || "").slice(0, 12000);

  if (!question) return reply(400, { error: "Missing 'question'" });

  const key = process.env.API_KEY;
  if (!key) return reply(500, { error: "Server not configured: API_KEY missing" });

  const base = (process.env.API_BASE || "https://api.groq.com/openai/v1").replace(/\/+$/, "");
  const model = process.env.MODEL || "llama-3.3-70b-versatile";

  const system =
    "You are Bosla AI, a decision-intelligence assistant. Use ONLY the dataset " +
    "summary provided to answer the user's question with specific numbers from it. " +
    "Be concise (3-5 sentences) and end with one clear recommended action. " +
    "If the summary does not contain the answer, say so plainly rather than guessing.";
  const user = "DATASET SUMMARY:\n" + (summary || "(none provided)") + "\n\nQUESTION: " + question;

  let r, data;
  try {
    r = await fetch(base + "/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        max_tokens: 500,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    data = await r.json();
  } catch (e) {
    return reply(502, { error: "Upstream request failed: " + String(e) });
  }

  if (!r.ok) {
    const msg = (data && data.error && data.error.message) || "Model API error";
    return reply(502, { error: msg });
  }

  const answer =
    ((data.choices && data.choices[0] && data.choices[0].message &&
      data.choices[0].message.content) || "").trim();

  return reply(200, { answer });
};
