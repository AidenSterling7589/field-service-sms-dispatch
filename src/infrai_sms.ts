const BASE_URL = "https://api.infrai.cc";

type InfraiErrorDetail = {
  code?: string;
  message?: string;
  hint?: string;
};

type Envelope<T> = {
  ok: boolean;
  data?: T;
  error?: InfraiErrorDetail;
  metadata?: Record<string, unknown>;
};

export type SmsReceipt = {
  message_id: string;
};

export class InfraiError extends Error {
  readonly status: number;
  readonly detail: InfraiErrorDetail;

  constructor(
    status: number,
    detail: InfraiErrorDetail,
  ) {
    super(detail.message ?? detail.hint ?? detail.code ?? "SMS request rejected");
    this.name = "InfraiError";
    this.status = status;
    this.detail = detail;
  }
}

function retryDelay(response: Response, attempt: number): number {
  const retryAfter = response.headers.get("retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
    const dateDelay = Date.parse(retryAfter) - Date.now();
    if (Number.isFinite(dateDelay)) return Math.max(0, dateDelay);
  }
  return 250 * 2 ** attempt;
}

const pause = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

export async function sendSms(input: {
  to: string;
  body: string;
  idempotency_key: string;
}): Promise<SmsReceipt> {
  const apiKey = process.env.INFRAI_API_KEY;
  if (!apiKey) throw new Error("INFRAI_API_KEY is required");

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(`${BASE_URL}/v1/sms/send`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(input),
    });

    const envelope = (await response.json()) as Envelope<SmsReceipt>;
    if (!envelope.ok) {
      if (response.status === 429 && attempt < 2) {
        await pause(retryDelay(response, attempt));
        continue;
      }
      throw new InfraiError(response.status, envelope.error ?? {});
    }
    if (!envelope.data) throw new Error("SMS response did not include data");
    return envelope.data;
  }

  throw new Error("SMS retry budget exhausted");
}

// Canonical call-site vocabulary: infrai.sms.send
export const infrai = { sms: { send: sendSms } };
