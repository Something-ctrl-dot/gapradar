export type RedactionResult = {
  redactedText: string;
  replacements: number;
};

export function redactPII(text: string): RedactionResult {
  let replacements = 0;
  let redactedText = text;

  const urlRegex = /https?:\/\/[^\s]+/g;
  redactedText = redactedText.replace(urlRegex, () => { replacements++; return "[URL]"; });

  const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
  redactedText = redactedText.replace(emailRegex, () => { replacements++; return "[EMAIL]"; });

  const phoneRegex = /(?:\+91|0)?[\s-]?[6-9]\d{9}\b/g;
  redactedText = redactedText.replace(phoneRegex, () => { replacements++; return "[PHONE]"; });

  const panRegex = /\b[A-Za-z]{5}[0-9]{4}[A-Za-z]{1}\b/g;
  redactedText = redactedText.replace(panRegex, () => { replacements++; return "[ID]"; });

  const aadhaarRegex = /\b\d{4}\s?\d{4}\s?\d{4}\b/g;
  redactedText = redactedText.replace(aadhaarRegex, () => { replacements++; return "[ID]"; });

  return { redactedText, replacements };
}

export function normalizeText(text: string): string {
  return text.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
}
