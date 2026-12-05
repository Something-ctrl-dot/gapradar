import { ClassificationResult, ReviewInput } from "./schema";
import { SYSTEM_PROMPT } from "./prompts";

export interface AIProvider {
  name: string;
  model: string;
  generate(reviews: ReviewInput[]): Promise<ClassificationResult[]>;
}

export class GeminiProvider implements AIProvider {
  name = "gemini";
  model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  private apiKey = process.env.GEMINI_API_KEY;

  async generate(reviews: ReviewInput[]): Promise<ClassificationResult[]> {
    if (!this.apiKey) throw new Error("Missing Gemini API Key");
    
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent?key=${this.apiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: { text: SYSTEM_PROMPT } },
        contents: [{ parts: [{ text: JSON.stringify(reviews) }] }],
        generationConfig: {
          response_mime_type: "application/json",
          temperature: 0.1
        }
      }),
      signal: AbortSignal.timeout(20000)
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Gemini Error ${res.status}: ${err}`);
    }

    const data = await res.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error("Empty Gemini response");
    return JSON.parse(text);
  }
}

export class GroqProvider implements AIProvider {
  name = "groq";
  model = process.env.GROQ_MODEL || "openai/gpt-oss-20b";
  private apiKey = process.env.GROQ_API_KEY;

  async generate(reviews: ReviewInput[]): Promise<ClassificationResult[]> {
    if (!this.apiKey) throw new Error("Missing Groq API Key");

    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${this.apiKey}`
      },
      body: JSON.stringify({
        model: this.model,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: JSON.stringify(reviews) }
        ],
        response_format: { type: "json_object" },
        temperature: 0.1
      }),
      signal: AbortSignal.timeout(20000)
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Groq Error ${res.status}: ${err}`);
    }

    const data = await res.json() as { choices?: { message?: { content?: string } }[] };
    const text = data.choices?.[0]?.message?.content;
    if (!text) throw new Error("Empty Groq response");
    
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : (parsed.reviews || parsed.results || [parsed]);
  }
}
