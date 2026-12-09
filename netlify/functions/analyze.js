const reply = (code, obj) => ({
  statusCode: code,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(obj),
});

const PROMPT = `Ты эксперт по одежде, обуви, аксессуарам и домашнему текстилю. Проанализируй фото.
Отвечай по-русски и только JSON такого вида:
{
 "is_textile": true или false (false, если на фото не вещь из этих категорий),
 "item_type": "тип вещи, например: джинсы, куртка, кроссовки, наволочка",
 "condition": "хорошее, среднее или плохое, и коротко почему",
 "defects": "видимые дефекты: дырки, пятна, потёртости, порванные швы; если нет, напиши 'не видно'",
 "repairable": true или false,
 "repair_tips": "что можно починить и как (2-4 предложения); если ремонт не нужен, объясни",
 "reuse_ideas": ["3-4 идеи, как использовать вещь без ремонта"]
}`;

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return reply(405, { error: "Только POST" });
  try {
    // Проверяем, что запрос от зарегистрированного человека
    const token = (event.headers.authorization || "").replace("Bearer ", "");
    const who = await fetch(process.env.SUPABASE_URL + "/auth/v1/user", {
      headers: { Authorization: "Bearer " + token, apikey: process.env.SUPABASE_KEY },
    });
    if (!who.ok) return reply(401, { error: "Войдите в аккаунт" });

    const { image } = JSON.parse(event.body);
    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
        body: JSON.stringify({
          contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: "image/jpeg", data: image } }] }],
          generationConfig: { responseMimeType: "application/json" },
        }),
      }
    );
    const data = await r.json();
    if (!r.ok) return reply(502, { error: "Ошибка Gemini: " + (data.error?.message || r.status) });
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    return reply(200, JSON.parse(text.replace(/```json|```/g, "").trim()));
  } catch (e) {
    return reply(500, { error: "Не удалось проанализировать фото: " + e.message });
  }
};
