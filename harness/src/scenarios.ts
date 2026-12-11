import { HOUR, MINUTE, ago, cairo } from "./clock";
import { coordinator, items, type Sketch } from "./build";

export interface Scenario { id: string; title: string; look: string; sketch: Sketch }

const invoiceFix = items.question("work", {
  question: "Merge the invoice export fix into release 4.2 today?",
  options: ["Merge today", "Wait for Sunday", "Drop it"],
  recommend: "Merge today",
  why: "QA passed on staging and finance needs the export for month end.",
}, { at: ago(25 * MINUTE), asker: "thr_work_invoice", askerTitle: "Invoice export fix" });

const priceAlert = items.alert("bricks", {
  title: "Supplier price list changed for 3 items",
  text: "Tile adhesive went up 8%. Two quotes sent this week still use the old price.",
  link: "https://example.com/price-list",
}, { at: ago(70 * MINUTE) });

const clinicText = items.question("erbareeq", {
  question: "What should the follow-up message to the clinic say about the new booking hours?",
}, { at: ago(2 * HOUR + 10 * MINUTE), askerTitle: "Clinic onboarding" });

const acVisit = items.closed(items.question("home", {
  question: "Book the AC maintenance visit for Saturday morning?",
  options: ["Book it", "Next week"],
}, { at: ago(3 * HOUR) }), "Booked for Saturday 10:00", ago(30 * MINUTE));

const banner = items.later(items.question("store", { question: "Approve the new homepage banner?", options: ["Approve", "Change it"] }, { at: ago(5 * HOUR) }), cairo(1, "09:00"));
const stock = items.later(items.alert("store", { title: "Low stock on 12 products" }, { at: ago(6 * HOUR) }), cairo(1, "09:00"));

const gym = items.question("personal", { question: "Renew the gym membership for another year?", options: ["Renew", "Not now"] }, { at: ago(40 * MINUTE) });

const needs: Sketch = {
  focus: "work",
  bots: {
    chief: { chatting: true },
    personal: { private: true, open: [gym] },
    home: { closedUnseen: [acVisit] },
    bricks: { open: [priceAlert], desks: [{ title: "Reply to Ahmed about the delivery date", summary: "Draft ready: delivery moves to Tuesday", label: "needs-you", at: ago(50 * MINUTE) }, { title: "Quote for the Maadi villa", label: "in-work", at: ago(2 * HOUR) }] },
    work: { open: [invoiceFix], workers: [{ title: "Invoice export: fix CSV column order", started: ago(12 * MINUTE) }, { title: "Draft release notes for 4.2", started: ago(41 * MINUTE) }], startedByYou: [{ title: "Payroll report question", active: 3 * HOUR }] },
    erbareeq: { open: [clinicText], desks: [{ title: "Clinic onboarding chat", summary: "Waiting for their logo files", label: "waits", at: ago(3 * HOUR) }] },
    store: { later: [banner, stock] },
    lab: { owes: 2 },
  },
  waiting: [{ title: "Move the photo backup to the new disk", at: ago(8 * MINUTE) }],
};

const quiet: Sketch = {
  focus: "work",
  bots: {
    chief: { chatting: true },
    work: { workers: [{ title: "Invoice export: fix CSV column order", started: ago(12 * MINUTE) }, { title: "Draft release notes for 4.2", started: ago(41 * MINUTE) }] },
    lab: { owes: 1 },
  },
};

const noDesks: Sketch = {
  focus: "work",
  desks: false,
  bots: {
    work: { open: [items.question("work", { question: "Ship the stock sync change to the shop tonight?", options: ["Ship tonight", "Tomorrow"], recommend: "Tomorrow", why: "Tomorrow morning has fewer orders." }, { at: ago(15 * MINUTE) })] },
    bricks: { open: [items.alert("bricks", { title: "A delivery was marked failed", text: "Order 1182 could not be delivered. The driver left a note." }, { at: ago(35 * MINUTE) })] },
  },
};

const rtl: Sketch = {
  focus: "erbareeq",
  bots: {
    erbareeq: { open: [
      items.question("erbareeq", { question: "هل نرسل عرض السعر للعميل اليوم؟", options: ["نعم، أرسله", "انتظر حتى الغد"], recommend: "نعم، أرسله", why: "العميل طلب العرض قبل نهاية الأسبوع." }, { at: ago(20 * MINUTE), askerTitle: "عرض سعر جديد" }),
      items.question("erbareeq", { question: "Fill in the shipping details for the Alexandria order.", fields: [{ key: "address", label: "Address" }, { key: "phone", label: "Phone" }] }, { at: ago(55 * MINUTE) }),
    ] },
  },
};

const crew: Sketch = {
  focus: "erbareeq",
  bots: {
    chief: { lastReply: ago(8 * MINUTE), unread: true },
    erbareeq: {
      lastReply: ago(49 * MINUTE),
      desks: [
        { title: "Test merchant, order 4471 for installation kits", label: "needs-you", at: ago(38 * MINUTE), listed: true },
        { title: "Payout 703 for installer Ahmed", label: "needs-you", at: ago(HOUR), listed: true },
        { title: "T", label: "waits", at: ago(HOUR + 5 * MINUTE), listed: true, held: true },
      ],
      startedByYou: [
        { title: "Test thread about the weekly merchant report", active: 13 * MINUTE, done: true },
        { title: "Short one", active: 20 * MINUTE },
      ],
    },
  },
};

export const SCENARIOS: Scenario[] = [
  { id: "needs", title: "Everything that can wait on you", look: "Questions with buttons, an alert, a private bot, a closed row, desks, a waiting thread, handoffs and Later.", sketch: needs },
  { id: "quiet", title: "Nothing waits on you", look: "Empty list, running workers and a chatting bot.", sketch: quiet },
  { id: "no-desks", title: "No desks plugin", look: "The desks plugin is not installed: no desk rows and no error.", sketch: noDesks },
  { id: "crew", title: "Desk threads under a bot in the thread list", look: "With surface=crew: each desk row under ERBareeq shows enough of its title to tell the desks apart, at every sidebar width.", sketch: crew },
  { id: "rtl", title: "Arabic question and a form", look: "Right-to-left question and options, and a question with a form.", sketch: rtl },
];

export { coordinator };
