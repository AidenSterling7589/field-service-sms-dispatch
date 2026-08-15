import { createServer } from "node:http";
import { ZodError } from "zod";
import { InfraiError, infrai } from "./infrai_sms.js";
import { decideWorkOrderAlert, workOrderUpdateSchema } from "./work_order_alert.js";

async function readJson(request: import("node:http").IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function reply(response: import("node:http").ServerResponse, status: number, value: unknown) {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(value));
}

export const server = createServer(async (request, response) => {
  if (request.method !== "POST" || request.url !== "/work-orders/dispatch") {
    reply(response, 404, { error: "route_not_found" });
    return;
  }

  try {
    const update = workOrderUpdateSchema.parse(await readJson(request));
    const decision = decideWorkOrderAlert(update);
    if (!decision.send) {
      reply(response, 200, { alerted: false, reason: decision.reason });
      return;
    }

    const receipt = await infrai.sms.send({
      to: decision.to,
      body: decision.body,
      idempotency_key: decision.idempotencyKey,
    });
    reply(response, 202, { alerted: true, messageId: receipt.message_id });
  } catch (error) {
    if (error instanceof ZodError || error instanceof SyntaxError) {
      reply(response, 400, { error: "invalid_work_order_update" });
      return;
    }
    if (error instanceof InfraiError) {
      const status = error.status >= 400 && error.status < 500 ? error.status : 502;
      reply(response, status, { error: error.detail.code ?? "sms_delivery_rejected" });
      return;
    }
    reply(response, 500, { error: "request_failed" });
  }
});

if (process.env.NODE_ENV !== "test") {
  const port = Number(process.env.PORT ?? 3000);
  server.listen(port, () => console.log(`Dispatch route listening on http://localhost:${port}`));
}
