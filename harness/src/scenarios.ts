import { DAY, HOUR, MINUTE, ago, cairo } from "./clock";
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

const woMove = {
  ...items.question("erbareeq", {
    question: "WO 5514's 15 Dec entries are locked because that day's batch was already posted to the ERP at 10:00. How should I handle the move to 14 Dec?",
    options: ["Leave it on 15 Dec, tell Mohamed why", "Move only the log date, ERP untouched"],
    recommend: "Move only the log date, ERP untouched",
    why: "The ERP receipts keep 15 Dec whatever the log says.",
  }, { at: ago(4 * MINUTE) }),
  contentRevision: "rev2",
  clarify: { name: "ERBareeq Bot", waiting: false, entries: [
    { by: "salem" as const, text: "how is that related to the erp am confused?", at: ago(3 * MINUTE) },
    { by: "owner" as const, text: "The log feeds the ERP. Each day's entries for a work order become one production batch, and that batch becomes the ERP production receipt. 15 Dec's batch was posted at 10:00, so its entries are locked.", at: ago(2 * MINUTE), revised: true as const },
  ] },
};

const repHandover = {
  ...items.question("erbareeq", {
    question: "Rep handovers: when a rep makes the transfer in Bricks, ERBareeq posts it to the ERP. Should I build it like that?",
    options: ["Yes, as a new sync job", "Yes, inside the custody build", "Not yet"],
    recommend: "Yes, as a new sync job",
    why: "Same checks and retry as the collections sync.",
  }, { at: ago(MINUTE) }),
  contentRevision: "rev1",
  clarify: { name: "ERBareeq Bot", waiting: true, entries: [{ by: "salem" as const, text: "But that assumes we keep the main safe at Bricks?", at: ago(20_000) }] },
};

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

const history: Sketch = {
  focus: "work",
  bots: {
    work: { workers: [
      { title: "Warehouse opening checklist", started: ago(5 * HOUR), inactive: true },
      { title: "Warehouse hidden task", started: ago(2 * HOUR), inactive: true, hidden: true },
    ] },
    personal: { private: true, workers: [{ title: "Warehouse private request", started: ago(HOUR), inactive: true }] },
  },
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
    ], desks: [
      { title: "منى عادل · Delivery date and seminar gift for the Maadi showroom, and the invoice for the second order", summary: "1 draft to approve", label: "needs-you", at: ago(9 * MINUTE) },
      { title: "Ticket 5511 · تحديث تاريخ الضمان لعميل المعادي الجديد بعد التركيب وإضافة نقاط الفني على الحساب", summary: "1 change to approve", label: "needs-you", at: ago(14 * MINUTE) },
      { title: "Ready for payment 147 · Mohamed Abdelrahman Hassan", summary: "Payout to approve", label: "needs-you", at: ago(30 * MINUTE) },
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

const pile: Sketch = {
  focus: "store",
  bots: {
    personal: { open: [items.alert("personal", {
      title: "Phone backup finished, but two apps could not be saved; the photo sync caught up; one person reports a Wi-Fi stall on the new router firmware.",
      text: "From the nightly device check.",
    }, { at: ago(5 * DAY) })] },
    work: { open: [
      items.alert("work", { title: "Customs declaration approved; fees of 41,200 EGP now wait for payment.", text: "From the customs watcher." }, { at: ago(3 * DAY) }),
      items.question("work", {
        question: "Pay the customs fees today from the main account, or wait for the supplier's credit note first?",
        options: ["Pay today", "Wait for the credit note"],
        recommend: "Pay today",
        why: "Storage at the port is charged per day from Sunday.",
      }, { at: ago(50 * MINUTE) }),
    ] },
    store: { open: [
      items.alert("store", { title: "1 store chat needs you: a delivery question about a project quote" }, { at: ago(5 * DAY + HOUR) }),
      items.alert("store", { title: "1 store chat was answered; a coordinator check is needed" }, { at: ago(4 * DAY) }),
      items.alert("store", { title: "Store orders: 1 confirmed order went to the courier; 1 needs a person." }, { at: ago(3 * DAY + 2 * HOUR) }),
      items.alert("store", { title: "1 store chat needs you: 1 draft to approve" }, { at: ago(2 * DAY) }),
      items.alert("store", { title: "Retargeting test, week 1: 1,400 EGP spent, 2 traced orders, 700 EGP per order.", text: "Verdict: stop. 700 EGP per order is over the 300 EGP limit." }, { at: ago(2 * DAY - HOUR) }),
      items.alert("store", { title: "2 buyer messages are open for over an hour with no reply seen." }, { at: ago(DAY) }),
      items.alert("store", { title: "1 store chat needs you: 1 exchange draft to approve" }, { at: ago(18 * HOUR) }),
      items.question("store", {
        question: "Refund order 1182 in full, or offer the buyer an exchange first?",
        options: ["Refund in full", "Offer an exchange"],
        recommend: "Offer an exchange",
        why: "The buyer asked for a different size and it is in stock.",
      }, { at: ago(20 * MINUTE) }),
    ] },
    security: { open: [items.alert("security", {
      title: "The home server needs a restart to finish a kernel update.",
      text: "Checks from outside found its ports closed, so nothing is exposed while it waits.",
    }, { at: ago(6 * DAY) })] },
  },
};

const shelf: Sketch = {
  focus: "erbareeq",
  bots: {
    erbareeq: { later: [
      items.later(items.question("erbareeq", {
        question: "Should the nightly stock export move from 02:00 to 04:00, after the backup?\n\nAsked before the switch in @thread:thr_former_erbareeq (a former chat of ERBareeq Bot).",
        options: ["Yes", "No"],
        recommend: "Yes, move it to 04:00",
      }, { at: ago(6 * DAY) }), null),
      items.later(items.question("erbareeq", {
        question: "Packing line 3 was used on only 5 days in the last 90, for 21 hours. Switch it off in the line list so it stops showing in the pickers? It can be switched back on at any time, and its old entries stay.\n\nAsked before the switch in @thread:thr_former_erbareeq (a former chat of ERBareeq Bot).",
        options: ["Switch off line 3", "Keep it on"],
        recommend: "Switch off line 3",
      }, { at: ago(4 * DAY) }), null),
      items.later(items.question("erbareeq", {
        question: "A late delivery is marked by hand today, and 9 of the last 40 marks were wrong. How should a late delivery be marked, and for how long?\n\nAsked before the switch in @thread:thr_former_erbareeq (a former chat of ERBareeq Bot).",
        fields: [
          { key: "f1", label: "Who confirms a late delivery", options: ["The branch manager, on the order", "The driver, in the app", "Automatic after 3 days"] },
          { key: "f2", label: "«غرامة التأخير» counts for", options: ["6 months", "Until the next order"] },
          { key: "f3", label: "Note for the driver" },
        ],
      }, { at: ago(5 * DAY) }), null),
      items.later(items.question("erbareeq", {
        question: "Which devices get the new price list on Saturday?\n\nDevices: one or more of Tablets / Tills / Label printers\nAnswer in your own words.\nAsked before the switch in @thread:thr_former_erbareeq (a former chat of ERBareeq Bot).",
      }, { at: ago(3 * DAY) }), null),
      items.later(items.question("erbareeq", {
        question: "Which report goes to the branch managers on Sunday?",
        options: ["Weekly sales", "Stock on hand"],
        recommend: "Weekly sales",
        why: "They asked for sales first at the last meeting.",
      }, { at: ago(2 * DAY), asker: "thr_erbareeq_reports", askerTitle: "Branch reports" }), cairo(1, "09:00")),
      items.later(items.alert("erbareeq", { title: "The test printer is out of labels", text: "Two label jobs wait in its queue." }, { at: ago(DAY) }), cairo(1, "09:00")),
    ] },
  },
};

const picture = items.question("lab", {
  question: "Which light should lead the collection?", options: ["Amber", "Blue"], recommend: "Amber", why: "The warmer shade shows the silhouette.",
}, { at: ago(5 * MINUTE) });
if (picture.kind === "question") {
  picture.contentRevision = "rev1";
  picture.body.choices = [{ id: "warm", label: "Amber", attachment: "amber.png" }, { id: "cool", label: "Blue", attachment: "blue.png" }];
}

export const SCENARIOS: Scenario[] = [
  { id: "picture", title: "Picture choice", look: "Preview and confirm one option.", sketch: { focus: "lab", bots: { lab: { open: [picture] } } } },
  { id: "desk-only", title: "Desk only", look: "An approval is the only item.", sketch: {
    focus: "bricks", bots: { bricks: { desks: [{ title: "Reply to Ahmed about the delivery date", summary: "Draft ready: delivery moves to Tuesday", label: "needs-you", at: ago(50 * MINUTE) }] } }
  } },
  { id: "needs", title: "Everything that can wait on you", look: "Questions with buttons, an alert, a private bot, a closed row, desks, a waiting thread, handoffs and Later.", sketch: needs },
  { id: "clarify", title: "Ask about this", look: "A card Salem asked about stays one card: his question and the bot's reply sit under the options, a revised card says so, and a pending question says the choice stays open.", sketch: { focus: "erbareeq", bots: { erbareeq: { open: [woMove, repHandover] } } } },
  { id: "history", title: "Earlier workers", look: "An earlier thread stays searchable. Hidden and private names stay out of search.", sketch: history },
  { id: "quiet", title: "Nothing waits on you", look: "Empty list, running workers and a chatting bot.", sketch: quiet },
  { id: "no-desks", title: "No desks plugin", look: "The desks plugin is not installed: no desk rows and no error.", sketch: noDesks },
  { id: "crew", title: "Desk threads under a bot in the thread list", look: "With surface=crew: each desk row under ERBareeq shows enough of its title to tell the desks apart, at every sidebar width.", sketch: crew },
  { id: "pile", title: "Twelve things at once", look: "Ten alerts and two questions stay short rows: only the next question is open, an alert's Done sits on its row, and a tap opens any row in place.", sketch: pile },
  { id: "shelf", title: "A bot with only Later items", look: "With panel=open: under Later, each row opens in place as its whole card, with every line of its text, its buttons or answer box, and Open chat. A question carried from the old plugin has its options as buttons, a form has a row to tap for each field and Send answers, and Open chat opens the former chat the text names, at a message.", sketch: shelf },
  { id: "rtl", title: "Arabic question and a form", look: "Right-to-left question and options, a question with a form to type in, and desk titles that mix Arabic and English: the cut is at the end of the topic.", sketch: rtl },
];

export { coordinator };
