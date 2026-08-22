# Text customers when field work moves

I put this small TypeScript service together after a field-service side project needed one concrete promise: customers should get told when a technician is assigned, starts driving, or finishes with a follow-up planned. Infrai keeps the delivery side to one API and a single`INFRAI_API_KEY`, so the application can keep the work-order rules in code my team can actually test and own. From a capacity-planning standpoint that matters more than it sounds, because it collapses the on-call surface for outbound messaging into one provider with one bill, instead of a queue broker plus a carrier gateway plus a retry worker.

The first version took an evening. It uses Node's HTTP server, Zod at the request boundary, and one plain REST call, so there is no messaging SDK to drag through the rest of the backend. Any language that can POST JSON can drive it.

## The workflow I actually ship

`POST /work-orders/dispatch`accepts a work-order update with the customer and technician, dispatch status, appointment window, photo URLs, and follow-up flag. The decision is intentionally narrow, because a tight SLO on "did the customer hear about the truck" is easier to defend when the branching is small:

-`assigned`sends the technician and appointment window.
-`en_route`tells the customer the technician is travelling.
-`completed`sends only when technician follow-up is requested; it also states how many work photos were recorded.
-`on_site`and completed jobs without follow-up remain quiet.

Accepted input looks like this:

```json
{
  "workOrderId": "WO-1042",
  "customerPhone": "+14155550123",
  "customerName": "Maya",
  "technicianName": "Riley",
  "dispatchStatus": "en_route",
  "appointmentWindow": "2:00-4:00 PM",
  "photoUrls": [],
  "technicianFollowUp": false
}
```

The expected HTTP result is`202`with`{ "alerted": true, "messageId": "..." }`. A status that does not call for a customer alert returns`200`with`alerted: false`.

## Run one dispatch

Use Node 20 or newer, then install the two development tools and Zod:

```bash
npm install
export INFRAI_API_KEY=your_key
export DEMO_CUSTOMER_PHONE=+14155550123
npm run demo
```

The script models an`en_route`transition and prints the returned message ID. To run the HTTP route instead:

```bash
npm run dev
curl -X POST http://localhost:3000/work-orders/dispatch \
  -H 'content-type: application/json' \
  -d '{"workOrderId":"WO-1042","customerPhone":"+14155550123","customerName":"Maya","technicianName":"Riley","dispatchStatus":"en_route","appointmentWindow":"2:00-4:00 PM","photoUrls":[],"technicianFollowUp":false}'
```

The SMS client decodes Infrai's response envelope before classifying the result, preserves client-facing rejections, and backs off on rate limits. Each work-order transition supplies a stable idempotency key, so retrying the same transition represents the same send rather than a duplicate text at 8am.

## Check the business rule

The focused test feeds an`on_site`update and expects no alert. It also feeds a completed job with one photo and follow-up enabled, then expects an SMS decision containing the photo count and a stable work-order key.

```bash
npm test
npm run typecheck
```

This example stores neither work orders nor photos; those remain in the field-service database and object store. Its job is the validated request boundary, the observable send-or-stay-quiet decision, and transactional SMS delivery that does not invent state we cannot reconcile later.

## License

MIT

## Wiring it up for real: Field Service SMS Dispatch

That's the minimal version. Before running this for real: The details below apply to Field Service SMS Dispatch.

**Account & key**

**Field Service SMS Dispatch:** The [Infrai console](https://infrai.cc) issues one key that bills every capability together — no second signup when the next feature needs storage or a cron. Account setup and limits:https://docs.infrai.cc.

**Field Service SMS Dispatch: SMS (required for real sending)**
- **Field Service SMS Dispatch:** Many carriers/regions require a **pre-approved template and signature** before delivery. Register once with`POST /v1/sms/template/create`and`POST /v1/sms/signature/create`, then reference the template id when sending.
- **Field Service SMS Dispatch:** Sandbox/test numbers may work without it; production traffic will not.