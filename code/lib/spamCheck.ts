// Spam checks for every public form. Server only.
// Order: fixed rules first (free, instant), then an OpenRouter classifier.
// The classifier fails open: if it is down or not configured, the lead goes through.

export type SpamInput = {
  formName: string;
  email?: string;
  // Give firstName and lastName when the form asks for them apart, else fullName.
  firstName?: string;
  lastName?: string;
  fullName?: string;
  // Every answer the person gave, label -> value. The classifier reads these.
  fields: Record<string, string>;
};

export type SpamField = "email" | "name" | "firstName" | "lastName";

export type SpamResult =
  | { ok: true }
  | { ok: false; error: string; field?: SpamField; reason: string };

const DEFAULT_SPAM_DOMAINS = ["litec.ac.at", "dakl.org", "mypolkschools.net"];

// Words that are never a real first or last name.
const BLOCKED_NAME_WORDS = [
  "whatsapp",
  "telegram",
  "wechat",
  "viber",
  "skype",
  "crypto",
  "bitcoin",
  "casino",
  "viagra",
];

const GENERIC_ERROR = "We could not accept this submission. Check your details or email us directly.";

// Defaults plus SPAM_DOMAINS (comma separated) from the environment.
export function spamDomains() {
  const extra = (process.env.SPAM_DOMAINS ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  return new Set([...DEFAULT_SPAM_DOMAINS, ...extra]);
}

function splitEmail(email: string) {
  const at = email.lastIndexOf("@");
  if (at < 0) return { local: email, domain: "" };
  return { local: email.slice(0, at), domain: email.slice(at + 1).toLowerCase().replace(/\.$/, "") };
}

export function isSpamDomain(domain: string, list = spamDomains()) {
  if (!domain) return false;
  for (const blocked of list) {
    if (domain === blocked || domain.endsWith(`.${blocked}`)) return true;
  }
  return false;
}

export function hasBlockedWord(name: string) {
  const lower = name.toLowerCase();
  return BLOCKED_NAME_WORDS.some((word) => lower.includes(word));
}

// Fixed rules. Returns the first rule that fails, or null.
export function ruleCheck(input: SpamInput): Exclude<SpamResult, { ok: true }> | null {
  const email = (input.email ?? "").trim();
  if (email) {
    const { local, domain } = splitEmail(email);
    if (/^\d+$/.test(local)) {
      return { ok: false, field: "email", reason: "email local part is digits only", error: "Use an email address with your name in it." };
    }
    if (isSpamDomain(domain)) {
      return { ok: false, field: "email", reason: `spam domain ${domain}`, error: "Use a different email address." };
    }
  }

  const split = input.firstName !== undefined || input.lastName !== undefined;
  if (split) {
    const first = (input.firstName ?? "").trim();
    const last = (input.lastName ?? "").trim();
    if (!first || hasBlockedWord(first)) {
      return { ok: false, field: "firstName", reason: "first name missing or blocked", error: "Enter your first name." };
    }
    if (!last || hasBlockedWord(last)) {
      return { ok: false, field: "lastName", reason: "last name missing or blocked", error: "Enter your last name." };
    }
  } else if (input.fullName !== undefined) {
    const parts = input.fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length < 2 || hasBlockedWord(input.fullName)) {
      return { ok: false, field: "name", reason: "first or last name missing or blocked", error: "Enter your first and last name." };
    }
  }

  return null;
}

const POLICY = `You screen inbound form submissions for Noah, a B2B company, and decide if one is spam.

SPAM (spam = true):
- Unsolicited sales pitches: SEO, link building, web design, app development, lead lists, marketing services, outsourcing offers.
- Crypto, investment, loan, casino, adult or pharma content.
- Messages asking to continue on WhatsApp, Telegram or similar, or with a phone number as the main call to action.
- Gibberish, random characters, keyboard mashing, or text that does not fit the form.
- Fake names (brand names, messenger names, single letters, the same word as first and last name).
- Links to unrelated sites, or text clearly written by a bot or template.

NOT SPAM (spam = false):
- A real person or company asking about Noah's product, pricing, a demo, partnership, a job or support, even if short or in another language.
- Short but plausible answers. When unsure, choose false.

Reply with JSON only: {"spam": true|false, "reason": "<at most 12 words>"}`;

function classifierConfig() {
  const key = process.env.AI_API_KEY?.trim() || "";
  const base = (process.env.AI_BASE_URL?.trim() || "https://openrouter.ai/api/v1").replace(/\/$/, "");
  // Jev Router picks the model and reasoning effort per request.
  const model = process.env.SPAM_MODEL?.trim() || "typesafe/jev-router";
  return { key, base, model };
}

function submissionText(input: SpamInput) {
  const lines = [`Form: ${input.formName}`];
  for (const [label, value] of Object.entries(input.fields)) {
    const clean = String(value ?? "").trim();
    if (clean) lines.push(`${label}: ${clean.slice(0, 1500)}`);
  }
  return lines.join("\n").slice(0, 6000);
}

// Returns spam: true only on a clear verdict. Any failure returns spam: false.
export async function aiCheck(input: SpamInput): Promise<{ spam: boolean; reason: string }> {
  const { key, base, model } = classifierConfig();
  if (!key) return { spam: false, reason: "classifier not configured" };
  const referer = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://noah.support";

  try {
    const response = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "HTTP-Referer": referer,
        "X-Title": "Noah spam check",
      },
      body: JSON.stringify({
        model,
        max_tokens: 800,
        temperature: 0,
        reasoning: { effort: "low", exclude: true },
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: POLICY },
          { role: "user", content: submissionText(input) },
        ],
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      console.error("[spamCheck] classifier status", response.status);
      return { spam: false, reason: "classifier error" };
    }
    const body = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    const content = body.choices?.[0]?.message?.content ?? "";
    const match = content.match(/\{[\s\S]*\}/);
    const verdict = JSON.parse(match ? match[0] : content) as { spam?: unknown; reason?: unknown };
    return { spam: verdict.spam === true, reason: String(verdict.reason ?? "").slice(0, 200) };
  } catch (error) {
    console.error("[spamCheck] classifier failed:", error);
    return { spam: false, reason: "classifier error" };
  }
}

export async function checkSpam(input: SpamInput): Promise<SpamResult> {
  if (process.env.DISABLE_CAPTURES?.trim().toLowerCase() === "true") return { ok: true };

  const rule = ruleCheck(input);
  if (rule) {
    console.info(`[spamCheck] ${input.formName} blocked by rule: ${rule.reason}`);
    return rule;
  }

  const verdict = await aiCheck(input);
  if (verdict.spam) {
    console.info(`[spamCheck] ${input.formName} blocked by classifier: ${verdict.reason}`);
    return { ok: false, error: GENERIC_ERROR, reason: `classifier: ${verdict.reason}` };
  }
  return { ok: true };
}

// The 400 response for a blocked submission. fieldIds maps a SpamField to the form's own field key.
export function spamResponse(
  result: Exclude<SpamResult, { ok: true }>,
  fieldIds: Partial<Record<SpamField, string>> = {}
) {
  const fieldId = result.field ? fieldIds[result.field] : undefined;
  return Response.json(
    { error: result.error, ...(fieldId ? { fieldErrors: { [fieldId]: result.error } } : {}) },
    { status: 400 }
  );
}

type FlowAnswer = { fieldId: string; label: string; value: string; key?: string; fileId?: string };

// Builds the spam input for a landing flow form from its stored answers.
// fieldIds maps each SpamField back to the field id the form shows the error on.
export function flowSpamInput(formName: string, answers: FlowAnswer[]) {
  const input: SpamInput = { formName, fields: {} };
  const fieldIds: Partial<Record<SpamField, string>> = {};

  for (const answer of answers) {
    if (answer.fileId) continue;
    const value = answer.value.trim();
    if (value) input.fields[answer.label] = value;

    if (answer.key === "email" && !input.email && value) {
      input.email = value;
      fieldIds.email = answer.fieldId;
      continue;
    }
    if (answer.key !== "name") continue;

    // Split name fields store ids as "<field>:first" and "<field>:last".
    const split = answer.fieldId.match(/^(.*):(first|last)$/);
    const label = answer.label.trim().toLowerCase();
    const part = split
      ? split[2]
      : /first|given|fore|voor|pr[eé]nom/.test(label)
        ? "first"
        : /last|family|sur|achter/.test(label)
          ? "last"
          : "full";
    const errorId = split ? split[1] : answer.fieldId;
    if (part === "first") {
      input.firstName = value;
      fieldIds.firstName = errorId;
    } else if (part === "last") {
      input.lastName = value;
      fieldIds.lastName = errorId;
    } else if (input.fullName === undefined) {
      input.fullName = value;
      fieldIds.name = errorId;
    }
  }

  // An optional name field left empty is not a reason to block.
  if (!input.firstName && !input.lastName) {
    delete input.firstName;
    delete input.lastName;
  }
  if (!input.fullName) delete input.fullName;
  return { input, fieldIds };
}
