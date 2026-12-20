# Changelog

All notable changes to Radar Sidebar are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/).

## Unreleased

- The bot rail shows that a bot is working and that a question just arrived (20 Dec 2026, Salem: "inspect actual code, copy whats suitable to make the experience at our bots better"). The working mark on a collapsed-sidebar rail face was a still 8 px dot; it is now a small pill with three dots that pulse left to right, the same thinking dots as in BB Bots. A rail "?" count, and a "?" badge on a bot avatar, pops with a small wiggle for half a second when it appears or its count changes, then stays still. Reduce Motion and Radar's Motion setting keep everything still; the Motion setting now also reaches the faces in the Bots view, where it never did (`CollapsedBots.tsx`, `BotAvatar.tsx`, `RadarThreadList.tsx`, `crew/motion.ts` `useCrewMotionEnabled`, `styles/stage.css`, `styles/bots.css`). The motion curves are adapted from Bloub (MIT); see `THIRD_PARTY.md`.
- Idle and asleep bots blink and breathe now and then (18 Dec 2026, Salem: "Idle bots blink and breathe now and then"). Every idle or asleep character face that is on screen, at every size (the bot rail, bot cards, the Chats grid, stage faces, card and lane heads), plays its idle or asleep clip once at a random 6 to 14 seconds (the first within 1.5 to 9 seconds), then returns to its still. One shared timer picks each face's next slot clear of the others, so the set never moves together. Faces scrolled out of view, a hidden tab, the Motion setting off and Reduce Motion keep stills and take no timer slot. Working still loops, and the 8-second idle pulse on faces of 44 px and up is gone (`crew/restBeats.ts`, `crew/motion.ts`, `BotFace.tsx`, `StageFace.tsx`, `styles/crew.css`).
- A question with a form is answered on its card (11 Dec 2026, Salem: "Build tap fields for forms"). The card said "This question has a form. Open the chat to fill it in.", so a form could only be answered from the bot's chat. Each field is now on the card: its choices as a row to tap (a tap picks, a second tap clears), or a box to type in; Send answers lights up once every field has an answer and says how many are still missing. The answer is one "field: answer" line for each field, the same text the bots plugin's own card sends. A form runs in the direction of its question: a field whose label starts with an Arabic term in an English question keeps its choices on the left (seen on a live card the same evening, where such a field had flipped to the right). The text answer stays underneath for an answer in your own words. The "You answered" row keeps the answer's line breaks, so a form's answer reads one field to a line (`QuestionForm.tsx`, `words.ts` `formAnswer`, `styles/waits.css`).
- Open chat on a card opens where its question was explained (11 Dec 2026, a follow-up to the entry below). A question carried from the old plugin is asked from the bot's new chat, which holds only the handover, so Open chat still ended there and only the link in the text reached the old chat. Open chat now asks the bots plugin for the item's place with no thread named and opens the thread and message that come back: the asking chat when it holds the reply, or else the thread the item's own text names; with no place it opens the asking chat as before (`lib/bots/place.ts` `opensWhereAsked`, `ItemCard.tsx` `Foot`). The links in a card's header and text are unchanged.
- A Later item can be read and answered where it is, and a card's links land on the message that asked (11 Dec 2026, Salem on his phone, looking at a bot with five Later questions: "Its impossible to get context on each one of those as the clicks go to handover threads it seems, so I'm unable to take any decision here").
  - Under Later, each item was one cut line with "Answer now", which only moved it up the list. Now it is a row like any other and opens in place as its card: the whole text, the buttons or the answer box, and Open chat. A Later card has no Later button and no swipe to Later. "Answer now" is gone (`WaitsList.tsx` `LaterFold`, `Peek` in `ItemCard.tsx`; a Later row is now an `ItemRow` in `lib/bots/waits.ts`).
  - An open card showed six lines of its question and three of its reason, and the rest could not be read anywhere. It now shows all of it (`styles/waits.css`).
  - Open chat, the "for …" link in a card's header and a thread link in its text that names no message opened the thread at its end, far from the question. They now ask the bots plugin where the item was raised (`item.place`) and open the thread at that reply; with no answer in 1.5 seconds, or from a bots plugin without the call, the thread opens as before (`lib/bots/place.ts`).
  - A bot's work panel opens its Later fold by itself when nothing else of that bot waits, so "N items for later" on the bot row leads straight to the items (`BotWork.tsx`, `laterStartsOpen`). The thread list's lane keeps the fold closed.
  - The harness scene `shelf` (with `panel=open`) is a bot with only Later items, and the harness log names the message a link opens.
- A desk row in the Needs-you list cuts a title in two scripts at the right end (11 Dec 2026, seen on a live desk titled with an Arabic name and an English topic: the "…" sat before the topic, as if its start were missing). When the part before the first ` · ` and the part after it run in different directions, `DeskTitle.tsx` lays the two lines out in the direction of the last part, so the "…" lands where the topic stops, and keeps each part in its own direction. The row still shows two lines; titles in one direction look as before. `lib/bots/deskTitle.ts` holds the rule; the harness scene `rtl` has three desks to look at.
- The Needs-you list is short rows instead of one card per item (11 Dec 2026, Salem on his phone: "One long list sucks UX wise"; ten alerts ran over three screens). When more than one question or alert waits, each is a row with its first line, "Asks you" or "Tells you", and the time. One is open as the card it always was: the first question of a bot that is not private, or the row Salem taps; the arrow in its header folds it back. An alert's row has its own Done, the swipes work on a row as on a card, and a lone item is always open.
  - Within a bot, questions now come before alerts and desks. A bot with more than four rows shows three and "N more", so one busy bot cannot push the others off the screen. The heading still counts every row.
  - `lib/bots/folds.ts` decides which item is open (`focusOf`) and which rows sit under "N more" (`stackOf`); `Peek` in `ItemCard.tsx` draws the row; the harness scene `pile` shows twelve items at once.
- A thread link on a Needs-you card that names a message (`@thread:thr_…#msg=42`) opens the thread at that message, as the bots plugin's own card does (11 Dec 2026, follow-up to the entry below, whose link opened only the thread). `LinkedText` passes the message number to `openThread`, and each place that opens a thread for the lane (`RadarThreadsList.tsx`, `RadarThreadList.tsx`, `DispatchBoard.tsx`, `BotPanelTab.tsx`) hands it to `useBbNavigate().toThread(id, { messageSeq })` through `atMessage` in `threadActions.ts`. Opening a thread without a message works as before; in the Bot tab a message link into the thread already open now reveals the message instead of doing nothing.
- A Needs-you card shows a thread reference (`@thread:thr_…`) as a link named "the thread" instead of the raw id, and its time stays on one line (11 Dec 2026, from the first hours on the bots plugin: carried cards read "Asked before the switch in @thread:thr_…" and the header broke "7 Dec," from "21:06"). The splitter is `lib/bots/refs.ts`, a copy of the bots plugin's; `components/radar/needs/LinkedText.tsx` draws it; one-line rows read "the thread" as plain text.
- A thread row's title keeps the line and the tag and time give way (11 Dec 2026, found on the second bb: desk rows under ERBareeq read "Tes…", "Payo…" and "T…"). The title used to get only what the project tag and the time left over. Now it claims about twenty characters first (`styles/row-layout.css`, `.radar-row-title-text`); when the tag and time do not fit beside that, they move together to a second line at the row's trailing edge and the title takes the whole first line. A short title still keeps them beside it, and when space is tight the tag shortens before the time. Every thread row in the list shares the rule, on desktop and phone; two-line titles and the Working drawer look as before.
  - A desk row under its bot's card drops the desks project tag, which only repeated the bot (`components/radar/botScope.ts` `botDeskProjectId`, `RadarGroupList.tsx`). Workers in other projects keep theirs.
  - The harness renders the real thread list: `?s=crew&surface=crew&width=320`, and `npm run crew` photographs it at 240, 262, 320 and 460 px and on a phone, and fails when a row is wider than the sidebar or its parts overlap.

- Radar reads the new `bots` and `desks` plugins and no longer uses the old bots plugin (10 Dec 2026, bots rebuild, build 8). Entries below this one describe the old plugin and are history.
  - One Needs-you list from one `overview` read: open questions and alerts grouped by bot in the bots' order, rows a bot closed until Seen, needs-you desks (they open the Desks panel; Radar never approves or sends one), then waiting threads. Handoffs are a quiet count per bot. The heading count is exactly the rows shown (`lib/bots/waits.ts`, `components/radar/needs/WaitsList.tsx`).
  - Questions are answered in place with the option buttons (the recommendation marked), a typed answer or Later; alerts take Done or Later. A second tap sends nothing, and the answered row stays for three seconds (`lib/bots/writes.ts`, `components/radar/needs/ItemCard.tsx`). A private bot's text stays behind Show.
  - Later folds to one line with Answer now.
  - Freshness: Radar polls `overview.version` and the desks `version` every 5 seconds while visible, on focus and after its own write, and reads only when the number changed. No saved copy: the 120-second cache and the local bot caches are gone (`lib/bots/feed.ts`, `lib/bots/poller.ts`, `dropOldBotCaches`). A plugin that stops answering keeps the last list and says "Not updated since HH:MM" after 30 seconds. A server without `desks` has no desk rows.
  - The bot work panel and Bot tab show the bot's Needs-you rows, running workers from bb's own threads, its desks and the chats you started. Tasks, topics, the ask strip over the message box, Remind me, the Automations link and Radar's own Needs RPCs (`crew_needs_*`, `crew_remind`, `crew_asks`) are removed.

- A bot row's "N questions for you" counts exactly what the Needs-you lane lists (10 Dec 2026, Salem: "Showing a pending question but there actually isn't any question can see in any place", then "Go ahead with the plan."). Both read bots core's new `waiting` list for the bot (`lib/waitingOnYou.ts` `owed`), resolved to the rows Radar shows; an item Radar cannot show is left out of both. The row no longer adds topics marked needs-you, which counted a topic whose question was answered or parked, and counted a topic question twice. Not now takes an item off both at once. With an older core that sends no list, the same rule runs on the rows themselves. The Needs-lane list builder moved to `components/radar/needItems.ts` so it can be tested without the app; the stale snapshot recount in `lib/notNow.ts` is gone.

- Decisions stay in the Needs-you lane after bots core moves them into question records (`lib/needs.ts` decisionItem and withDecisions, `lib/needsServer.ts`, `lib/needsClient.ts`; 9 Dec 2026, Salem on the release 4 plan: "From the question record"). The lane's list reads Needs items and open or Later decision questions together, so a decision keeps its row, its decision colour, its recommend button and its row id (the old item id when it had one). Done and Undo on a decision call `needs_done`; Snooze and Not now call `needs_not_now` with the chosen time. A decision still held as a Needs item, as on an older core, shows once, as that item.

- A bot task row shows a ready result, the last change and a link to the result (`components/radar/panel/status.ts`, `TaskDetails.tsx`, new `taskResult.ts`, `lib/botTasks.ts`; 8 Dec 2026, bots-100x plan, "The Radar row shows the owner, the next check and the last change"). A worker result the bot has not passed on yet reads "Result ready · from its worker 10m ago" in the Working group. The details add "Last change: you, 5m ago" (or its worker, or the bot) and "Open the result" for a web link or a result thread. Bots core sends `result` and `movedBy` on each row.
- The bot Work panel is sorted by who moves next and reads in one line per row (8 Dec 2026, Salem: "lets now focus on siimplifying and fixcing this page all over the bots", then "Go ahead with the plan."). Store Bot's panel was one Waiting list of 28 rows mixing 11 waits on people with 17 checks the bot runs itself, each row a Continue button and a review time ("Next check 15:30") instead of the reason, and names such as "Waiting on Lina has not replied to" clipped from the reason by core. Now:
  - The header is one sentence of jump links, such as "Nothing needs you. 11 wait on people, 17 bot follow-ups" (`PanelTally.tsx`, `panelTally`). Needs you and Stuck keep their colours.
  - Waiting is split into "Waiting on people" (`waitFor` someone else or you), sorted by who holds the wait with you first, and "The bot follows up", folded to one line with its next check ("Next: Phone video ads, next check 15:27"); its header link opens and scrolls to it (`FollowUpsSection.tsx`, `panelModel` `people`, `followUps`).
  - A waiting row's line is the bot's wait reason in plain words, then the next check (`taskWords.ts` `waitReason`, `status.ts`). The review time alone shows only when there is no reason.
  - A row waiting on people shows who holds it as a chip on the right ("Lina", "a buyer", "TikTok review", "You"), from the holder the bot set with `task_wait`, which bot_tasks already sent and Radar ignored (`lib/botTasks.ts` `holder` replaces `waitOn`; `stage.ts` `awaitedPerson` and the sidebar's "Waiting on …" use it too).
  - Continue is kept only on question and stuck rows. Other open rows offer "Continue in chat" in their details (`WorkRow.tsx`).
- A topic waiting on a wake more than 6 hours away leaves the sidebar until 6 hours before it (8 Dec 2026, Salem chose "Hide until it wakes" after asking about Store Bot's phone video topic: "the thread will be in the sidebar till 13 dec?? how is that good or ok"). That topic waits for Codex quota until Thu 10 Dec 20:53, with a wake at 21:05, and sat under the bot as a waiting row for two days. Now such a topic is left out of the bot's topic list, its count chip and the bot row's status (`lib/botTopics.ts` `asleep`, `sidebarTopics`; `stage.ts`; `DispatchBoard.tsx`). It comes back by itself 6 hours before its wake, at once when its state changes (the worker updates or asks, or Salem writes in it), and while it is the open thread. A wait with no wake time still shows. The bot's Work panel and Bot tab still list it, and a waiting topic row with a wake now says when instead of "Waiting", such as "Until Thu 21:05" (`BotTopicList.tsx` `topicPill`).
- A long ask in the strip uses the same structured layout as core's pinned Needs card (8 Dec 2026, Salem: "this looks like shit, not easy to read, needs better formatting"). Bold lead-in labels, long paragraphs split into an opening line and a list, inline `(a) (b)`, `1) 2)` and ` - **Label:**` lists as real lists, `**bold**` rendered, a lone question in the body in bold, «…» drafts as quote blocks with their question moved under them, and core's `Requirement:` line as a footnote (`askBody.ts`, `StripQuestionBody.tsx`, `strip.css`). Text is 13.5 px on 20 px lines, at most 72 characters wide.
- A long single-paragraph ask in the strip gets the readable layout too (8 Dec 2026, Salem: "is that the new format for questions? looks like same as before?"). Only an ask with line breaks did; a 100-word paragraph still showed as one bold block. An ask over 160 characters now uses the paragraph layout, and its closing question sentence is split off the end of the paragraph and shown in bold above the answers (`askBody.ts` `shortAsk`). Decimals such as 1,039.5 and Arabic «؟» are handled. Matches core's pinned Needs card.
- A long ask in the strip over the message box is laid out to be read (Salem, 8 Dec 2026: "i need better formatting here to make it readable"). It showed every line as raw text in bold, with its first line twice (once as the heading, once as the body). Now the context is plain-weight paragraphs, `- ` and `1.` lines are real bulleted or numbered lists, the closing question sits apart in bold just above the answers, and a heading that only repeats the first line is dropped. When the context is taller than the strip allows, it scrolls with a fade at its bottom edge while the question stays in view. Arabic names keep their reading order: a name with a bracketed part, such as «احمد وشريف مهدي وشركاهم (الربيع للأدوات الكهربائية)», or with digits between its words, stays one right-to-left run everywhere Radar isolates Arabic (`rtlRuns.ts`) instead of splitting at the bracket and reading its halves in the wrong order.
- Unseen updates are removed (8 Dec 2026, Salem: "i want to remove that seen feature totally"). The updates pill on a bot row, the Unseen updates section of the Work panel and of the bot chat panel, their Jump, Seen and Mark all seen actions, the local seen marks (`lib/updatesSeen.ts`) and the `updates` field of the bot schema are gone, with the harness scenario that showed them. Bots core no longer sends updates.
- Bot topics inline (Salem approved the Bot Topics plan, 7 Dec 2026). A bot that core marks `topicsEnabled`, or that sends `topics`, lists its open topics right under its row in the Bots sidebar, like Telegram topics: needs you first, then active, waiting and done, newest first within each. Each row has a status dot, the title, a state pill (Needs you, Active, Waiting, Desk, Alert, Done), its status line and age, and is highlighted when it is the open thread; a tap opens the topic's thread, or its desk for a desk topic. Done and waiting topics have Archive (`topic_archive`); a bot with archived topics has History (N), which loads them with `topic_list` and offers Reopen (`topic_reopen`). A count chip on the bot row folds the list; the choice is kept per bot on this device (`radar-bot-topics-collapsed`) and a bot with open topics starts unfolded. Arrow keys walk from a bot into its topics, and Right arrow reaches the chip after the bot's menu button. The Bot tab also opens in a topic's thread and shows a Topics section. Bots without topics are unchanged. Needs orchestrator-mode with the topic RPCs; without them nothing new shows.
- Bot topics on the bot row and in the Work panel. A worker topic that needs Salem now puts the bot row in asking (its question as the ask) above working, waiting and done tasks; an active worker topic shows the bot working above waiting tasks and a task done today; a waiting topic shows its reason when nothing else moves; a done topic reads Done only on the day it finished. Desk topics count no needs and no work of their own, because the desk they mirror already does. The Work panel's Topics section hides a topic as soon as it is archived, leaves out desk topics whose desk the panel already lists, and is not shown empty. A bot whose topics flag is off but that still sends open topics (a rollback) keeps showing them, and History shows whenever core reports archived topics.

- Scroll traces no longer fill the plugin database. Tracing still only records after `bb radar-scroll debug on`, but stored batches were never deleted: `radar_scroll_traces` held 38,005 batches (292 MB of a 315 MB database) from one six-hour session on 6 Nov. While tracing is on, only the newest 500 batches from the last 24 hours are kept; `debug off`, or the switch expiring, deletes them. Fifteen seconds after the server starts, a one-off tidy clears an expired switch and its traces, drops tables nothing reads any more (the retired Crew coordinator's `crew_*` tables, the old answer finder's `radar_answers` and `radar_ask_places`, the retired bell's `presence_display_points` and `presence_view_confirmations`) and runs `VACUUM` only when a quarter or more of the file is free. On a copy of the live database that took 140 ms and left 2.2 MB. Pages no longer run a once-a-second trace flush timer unless the server says tracing is on.
- Scroll trace follow-ups. An expired tracing switch now deletes its traces as soon as anything checks it (a page asking whether tracing is on, `debug status`, or `debug on` again), and a server timer deletes them when the switch runs out, so an expired session never survives or leaks into the next one. A page whose tracing check fails pauses sampling, keeps what it buffered, and asks again after 1, 2, 4 seconds and so on up to a minute, instead of sampling forever with nothing sending. Turning tracing off and back on in the same page now restarts its listeners and sampling instead of staying off. During a long session with no new uploads, the server timer also drops batches once they pass 24 hours; a cleanup that fails logs a warning and tries again a minute later; and a late upload reply from an earlier tracing session or an unmounted page can no longer turn off a newer one.
- Dead code removed: `lib/unseenBoundary.ts`, the unused `needsFixtures.ts`, and functions no source calls since the panel and Needs-you rebuilds (`layoutBot`, `needRows`, `botMood`, `deskBadge`, `askPreview`, `askLine`, `dispatchSection`, `useHiddenThreads`, the test-only `reset*` hooks, and others).

- Smaller startup bundle (P0 mobile bundle diet, thr_6r2y4pb34x, 6 Dec 2026). The grouped thread list with drag and drop (`RadarThreadsList.tsx`, @dnd-kit), the bot work panel, the bot tab and the Remind me tab now load from separate chunks that bb downloads once startup settles; the bots sidebar, the Needs-you lane, the ask strip and thread scroll restore stay at startup. Startup JS as bb serves it drops from 558 KiB to 323 KiB (158 to 100 KiB brotli). With the Bots switch off, the grouped list is the startup view and appears one chunk download after the rest of the sidebar. 84 CSS rules whose classes no Radar or Orchestrator Mode source renders any more are gone (the old dispatch list, the stale and work-pill stage parts, rail tip rows), so app.css drops from 199.7 KiB to 191.0 KiB; every other rule keeps its order. Needs bb 0.50.2 or later with Plugin SDK 0.6.205 or later (`experimental_lazy`); Radar now builds against SDK 0.6.231, the version both hosts run, and passes threads to bb's thread action menus by ID.
- Actions harness: the test bb listens on 31566 (host daemon 31568, run lock 31565) instead of 49566, 49568 and 49565, below Linux's ephemeral range, and `start.sh` refuses ports inside that range. An outgoing local connection that happened to use 49566 as its source port held it for up to a minute after closing (TIME-WAIT), so bb failed to start with `EADDRINUSE` on all three tries while nothing was listening. That refused `bb-deploy` smoke checks on 22 Nov and 27 Nov and two proof runs on 3 Dec, none of them caused by the build.
- Actions harness: seeding waits for the bot's own turn. `salem()` takes only the request carrying its own text, not bb's worker-finished notice that can arrive first, and `say()` waits until the exact prepared reply is said, then for the bot to go idle. A notice queued just before a `say_file` message made the bot answer in a turn of its own a second later, after `say()` had already looked once and failed the `bb-deploy` smoke on 3 Dec.
- The ask strip over the message box shows the bot's whole question (Salem, 3 Dec 2026: "Fix the cut-off question strip"). It used to cut any question over 120 characters to a one-line form, so Home Bot's "Mum's meter ran out on 3 Dec and the home network (server, router, cameras) was off 03:43–07:47. Get a small UPS for the network corner?" read only up to "07:47.…" with no way to see the rest. The strip now wraps the full text in up to five lines; a longer question gets Show all (or a tap on the text), which opens it in place above the answer buttons. Short questions stay one line. The actions harness gains `longask/strip-full`, `longask/strip-longer` and `longask/strip-short`.
- Actions harness: a FAIL line in the run log names the checks that failed and what the case saw (cut to 300 characters), so a failed run, and a `bb-deploy` smoke refusal that prints the log's tail, shows why without opening `results.md`.
- Actions harness: a test bb that shuts down while starting is started again, up to three times. Its ports sit in Linux's ephemeral range, so an unrelated connection can briefly hold the host daemon's port; bb then stopped at once and the run crashed on its first command. On 14 Nov that refused a `bb-deploy` smoke check for a reason that had nothing to do with the build. `start.sh` now waits for bb to say it is ready, not only for the server to answer.
- Actions harness: one run at a time (Salem, thr_4hiytftfrq, 14 Nov 2026: "Go ahead with the plan."). The test bb uses fixed ports, so a second run stopped and wiped the first one's bb mid-run. `run.mjs` now takes a lock (it listens on 127.0.0.1 one port below the server port, 49565 by default, `PANEL_LOCK_PORT`) before it touches the test bb; a second run on the same ports, a developer's or `bb-deploy`'s new smoke check, prints who holds it and waits. A run on its own ports and `PANEL_ISO` still runs alongside. The lock is released when the process ends, however it ends. `npm test` also runs the lock's unit test.
- A task whose worker failed sits under Stuck as "Worker failed · no result came back" (Salem, thr_4hiytftfrq, 14 Nov 2026: "Do the small things"). Core now says "Its worker failed" for such a task instead of "Worker finished; the result is not checked yet", which the panel showed under Waiting as a result to check. The actions harness's `work/groups` case, marked until now as a known core fault, passes with this and core's change together.
- Actions harness: two cases follow core's new rule that a bot on result close cannot set a wait on Salem only for his acceptance. `relay/wait-then-nothing` now expects that wait to be refused at once, and `relay/acceptance-with-section` uses a reason that names more than a close, so the turn-end sign-off rule is still exercised.
- Unit test: "a queued answer retains its original task when another question opens" used ask keys that are not task ids, which stopped getting a chip on 8 Nov (3f08e2c), so it had failed since. It now uses task ids.
- Actions harness: `desks/groups` waits for the overdue desk wake before it reads the panel. Run on its own (`--only desks`) the case reached the panel within seconds of the test bb starting, before core's once-a-minute wake sweep had delivered the wake that came due while bb was off, so the desk still showed "Check overdue" and the case failed on every build; in a full run enough time had passed and it passed. `work/groups` still fails on the installed builds too (core shows a worker whose turn failed as a finished result), which the case records for its owner.
- The bot panel's More menu opens upward when there is no room below it, and an entry that cannot be pressed looks it (Salem, thr_4hiytftfrq, 13 Nov 2026: "Go ahead with the plan."). On a phone, a bot with a short panel (nothing open) showed only the first two entries of More; the rest ran off the bottom of the screen, which would have hidden core's new "Start a fresh session" entry. The menu now measures the room above and below its button (`menuPlacement.ts`), opens on the side that fits and scrolls inside what is left; the panel lets an upward menu show past its own edge. Disabled entries are dimmed. The actions harness gains `crowded/fresh-session-busy` (pressed while the bot is mid-turn: the request waits, and the handover starts when the turn ends; it failed on the core build that dropped such a request) and `quiet/fresh-session`: it opens More, reads the entry and the model under it, presses it and checks that core recorded the request and that the entry is then spent.
### Added (2026-11-13, Salem, thr_4hiytftfrq: "Go ahead with the plan.")

- A desk waiting with a draft shows the draft on its card in the bot panel, with the two answers core gives it ("Go, send it." and "Don't send it"). A tap opens that desk's chat at the draft and sends the answer, the same way a task's answer buttons do; Before it sends, the card asks core whether the draft it shows is still the desk's current one; when the desk has written a newer draft or is working again, nothing is sent and the card says the draft changed. Continue stays for anything else. A desk whose draft core has not read, or that is blocked on an answer, looks as before. In the week to 13 Nov he typed a bare "go", "send it" or "approve it" 21 times in ERBareeq's desk and side threads, after opening each one to read the draft.

### Changed (2026-11-12, Salem, thr_vngm9d2igd seq 26507: "Rebuild as one path")

- Needs you shows core's question list (`bot_tasks.questions`) exactly: one item per open question, Later for the ones parked with Not now. Radar no longer merges a saved ask into its task, rewrites step questions, marks asks as old, judges whether Salem answered, hides desks it guessed were answered, or lists outside threads from its own reading of the sidebar.
- Answer buttons are the question's own answers from core; a question with none gets Continue or Reply in chat. Not now and Bring back take the question's id.
- Removed: the answer and ask-place finders, the automation recovery check, `crew_answer_check`, the "Bot questions" @ mention (core's question mention covers it), and Radar's own plain-answer buttons.
- Panel actions harness: cases for every way in (wait, task ask, card, needs add, Decision needed line, desk, native form, outside thread) and out (his reply, a reply naming one task, a message not his, Not now, newer version, task resumed or finished, saved ask done, desk moved on, form answered), and `convert-check.mjs`, which seeds on one build, upgrades to another and compares what the panel shows.

### Changed (2026-11-12, Salem, thr_vngm9d2igd seq 25798: "its showing a lot of data and its not doing a very good job in terms of showing the status of each, the older closed ones, what needs immediate attention")

- The bot panel (the popover a bot's face opens) is rebuilt around whose move it is. Sections run Needs you, Stuck, Working, Waiting, Started by you, Later, Done, and the header counts the same groups ("2 need you, 1 stuck, 4 working"); each count jumps to its section. Tasks and desks share the sections, one set of marks and one status phrase each.
- Only questions are cards. The question is the headline, the task or chat it belongs to sits under it once, and an ask the bot has moved on from is a quieter card without answer buttons. A desk ask no longer repeats its subject, "Send the the ..." is fixed, and a non-chat desk no longer reads "feedback with Feedback".
- Everything else is a compact row: title, status and Continue. A working row shows what its worker is doing now (core's progress line); tapping a row opens its details (what was done so far, your ask, the goal, its workers).
- Stuck is its own red section: an overdue check, a machine that is off, a failed check nobody acted on (core's own "A check failed" line; checks that are only not proven yet while a task waits do not count), a retry after an error, and a worker core flags as quiet or going in circles. A queued task says "Queued for a free worker, next try 14:05" instead of "Next check 14:05".
- Done shows today's three newest; the rest of today and the week fold behind one button, grouped by day. Finished and for-your-info desks sit there too.
- The Bot tab's desk list uses the same status words, and a long status no longer squeezes the title into one word per line.
- New `harness/`: renders the real panel with fixture data in a browser and screenshots 20 scenarios on desktop and an emulated touch phone (`cd harness && npm install && npm run shoot`).

### Changed (2026-11-12, Salem, thr_vngm9d2igd seq 25396: "the \"working\" status is wrong for some i guess")

- Desks show the new core status `waiting` as "Waiting", or "Waiting on <name>" when the desk named who it waits on, with a blue ring instead of the filled working dot. A desk with a pending wake shows its time under the title ("Wakes tomorrow 09:00"), and the state on the right wraps within 45% of the row so a long name never squeezes the title. Desks sort need-you, working, waiting, info, deferred, done, and the header counts "N working · N waiting". The English guess that read "waiting on his reply" from a working desk's title is gone; the status alone decides.

### Removed (2026-11-07, Salem: "I want to stop the ChatGPT bridge, stop, remove, delete it all")

- The ChatGPT bridge's traces: the "Relayed via ChatGPT" request label and the `[via ChatGPT]` exclusion from Salem's own turns. Requests read "You asked" or "Bot request".

### Changed (2026-11-05, Salem: "i want a ui/ux/interaction/text/clarity hillclimb on the bots sidebar", round 1)

- A "Needs you" box at the top lists every question, desk and thread waiting on you, with the bot and age; one tap opens it. When nothing waits it says so.
- One "needs you" signal: an amber count on the bot's row (it opens what the bot needs), amber status text, the same amber in the box, the panel and Other threads. New replies are a blue dot and a bold name.
- Every bot row is the same height with a one-line status that leads with what matters: "Next check 21:20", "Working on Campaigns page redesign", "Your go: Redemption #126". The full line and counts are in the tooltip.
- Each bot row has a ⋯ button (on hover and keyboard focus, always on touch) that opens its panel; right-click and long-press still work.
- The selected row is a soft fill with a side bar, no ring; the ring shows only for keyboard focus. Rows have a hover fill and a spinner while a chat opens.
- The bot panel opens beside its row with a pointer to it, stays above the composer when there is room, and shows "Needs you" first, then Tasks, Desks, Started by you and the last 3 recent tasks (Show all).
- The panel's More menu no longer offers Delete, Archive, Pin, Rename or Regenerate title for a bot's chat.
- Plain words: "workers" not "helpers", no "+1 more", "Other threads (not run by a bot)", desk states in words instead of emoji, Sonnet and Haiku named like other models, bot-to-bot asks without transport prefixes or thread ids.
- Other threads sits right under the bots, so opening it no longer moves its header, and it ends with an "All threads" link.
- On phones the panel ignores taps for a moment after it opens, so lifting the long-press finger does not tap whatever is under it.

### Changed (2026-11-05, Salem: "lets stop using a dedicated threads tab, its just bots up top and threads at bottom by default collapsed. make sure the bots threads dont leak into the threads view at bottom")

- The Bots | Threads switch is gone. The sidebar is one list: bots on top, a Threads section at the bottom, collapsed by default and remembered per device.
- Threads lists only threads no bot owns: coordinators, their children and lifecycle-owned workers, desks and their workers, plugin-made threads (such as an unfinished rollover's new coordinator) and threads whose owner is out of view all stay out. It waits for the bot roster before listing anything.
- The Other group and the "Only in Threads" count are gone; "Started by you" in a bot's panel uses the same rule.
- All threads (a bot's ⋯ menu, or "N not filed · All threads") opens the full list with a Bots button to return. It no longer sticks across reloads.

### Changed (2026-11-05, Salem: "Desks group only" and "i need a visual way to know that i need to right click the erbaeeq bot")

- A bot's row in Bots wears a colored badge with the number of desks that need you (🟢 draft or 🟠 blocked): orange when any is blocked, green otherwise. Tapping it opens that bot's work panel at its Desks, without a right-click.
- Desks list 🟢 and 🟠 first, oldest waiting first, then ⏳ working, ⚪ info and ⏸ deferred; done stays folded. The header says "N need you · N working".
- Desk rows drop a leading status emoji from the title and never show raw `@thread:` references.
- Bots no longer shows a Needs-you lane, and no Radar lane ever shows a desk-keyed (`desk:`) item.

### Fixed (2026-11-02, Salem: "i still see the bots thread under the thread tab in the sidebar")

- Bot chats and their workers stay out of Threads while bots core is crashed or restarting. The sidebar keeps the last bot list until bots core says it is uninstalled or off, instead of dropping it after two minutes of errors.

### Changed (2026-10-31, Salem: "whatever we can fold into core will be better")

- Automations links open `/plugins/orchestrator-mode/bots/<bot>/automations`: the Bots page plugin was folded into bots core.

### Fixed (2026-10-31, Salem: "we got the co ord chats showing in the pinned of threads tab again")

- The switch's Threads view leaves bot chats and their workers out on its own, because the Bots tab shows them. It no longer depends on `botsPage`, which was found switched off today during a bb restart.

### Added (2026-10-31, Salem: "I need a way to see what bot has unread messages for me in the bots sidebar")

- A bot whose own chat has a reply you haven't read shows a dot on its face and a bolder name in the Bots list; screen readers hear "unread reply". Worker threads don't count, and the chat you have open never shows as unread.

### Changed (2026-10-31, Salem: "i dont want the automations tab in the sidebar, just bots and thread. that switcher looks bad and too big")

- The sidebar switcher holds only Bots and Threads. A bot's automations open from its Work panel (Chat · Automations · More).
- The switcher is a compact pill as wide as its labels: 28 px tall on desktop (was 34, full width), 34 px on phones (was 50) with an invisible margin that keeps a 44 px tap area.

### Changed

- **Two taps on every desk, and a bot's menu on a hold** (Salem, thr_2gjivwx8ea: "Before a click would show a context menu with tasks and click to chat that was useful", then "I wanted that AND a click to open the bot chat directly", and seq 2358 "I'm unable to open the bot context menu at all"). Each desk now has two separate buttons, each at least 44px tall:
  - **The character** opens the bot's chat. A chat badge sits at its side, and it fills in while that chat is open.
  - **The name plate** is a tab with a caret. It opens the bot's sheet under the room (its asks, all its tasks and a solid Chat button) and closes it on a second tap or ×. The drawer stays open, and every other bot's asks stay listed under the sheet.

  Holding either part of a desk on a touch screen (700ms, bb's own long-press time), or right-clicking it, opens bb's thread menu for the bot's coordinator instead: the same menu its row in Threads shows, with Open chat on top. The clicks a lifted hold sends are swallowed before either button sees them, until the next touch. A touch that moves is a scroll, and desks block text selection and the iOS callout. A line under the room says how ("Bot → chat · Name → work · Hold → more"), and on phones the work panel's Chat pill stays small so the title fits. Keyboard users get a ⋯ on each desk when it is focused. A sheet whose bot leaves the roster closes for good.
- Bots view answers are cleaned up the same way on every path (trimmed, blanks and repeats dropped, at most three), the reply prefill now lives under the Bots switch instead of at the list root, and the system's reduced-motion setting now also stops the view's transitions (Fable review, thr_46b47icyxr).
- **Bots view redesigned as a studio** (Salem, thr_2gjivwx8ea: "totally redesign it", then "go with studio"). Every bot sits at its own desk in a little room and acts out its state. A working bot types at a glowing laptop; a bot that needs Salem stands up in a warm light with a speech bubble counting its asks ("2 ?"). A stuck bot has a red light on its desk and a red "!" on its screen, and a bot with nothing to do sleeps with its screen off. Each desk's plate names the bot and says its state ("2 for you", "1 overdue", "2 working", "Quiet"). A whiteboard on the wall gives the day's counts ("4 asks · 1 stuck · 9 live", or "All quiet"), and the window shows day on light themes and a starry night on dark. Under the room, **Needs you** lists every ask with its question in full and the bot's suggested answers as buttons; an answer opens the thread with it typed in and sends nothing. **Now** groups the crew's live work by state (Stuck, Working, Up next), with Waiting, Done today and Earlier this week folded to a count. One tap on a desk opens that bot's chat (Salem, thr_2gjivwx8ea seq 2220: "A click on the bot icon should directly open the chat of it instead of needing two clicks"), and the desk whose chat is open wears a ring. Every ask and all live work are always on the page, so no question hides behind a bubble and there is no per-bot sheet to open first. Asks are no longer repeated as task rows. A task's details sit behind its age. Folds are stored under `radar-sidebar:bots-folds:v2`. Round 2 (crew tiles) is kept as a patch outside the repo.
- **The crew's characters redrawn** (Salem: "the bots characters need some love"), everywhere Radar shows a bot face. Each keeps its silhouette and now has volume (lit from above, with a soft highlight), a thin edge in its own deep tone, eyes with a catchlight, cheeks and a mouth, and one prop of its own: Personal's star antenna, Home's chimney, Bricks' hard hat, Work's handle, ERBareeq's bolt and Lab's flask of liquid. Each state has its own expression: calm when idle, eyes down with an open smile while working, raised brows and an "o" when it needs Salem, a worried frown when something failed, and asleep with a "z" when unreachable. Live work sits in inset grouped lists, and cards sit one step above the sidebar in light and dark. The harness serves bb's own Inter from the installed app (`?sheet=faces` shows every character in every state).

### Fixed

- Threads view: bot chats and their workers stay out of it while `botsPage` is on, so pinned bot coordinators no longer show there (Salem, 2026-10-29); with `botsPage` off it still lists every thread.
- Bots view: a task whose result waits for the bot's check no longer reads as working. It counts as "to check" in the bot's summary and its ring stands still; only a task whose own worker runs spins (Salem's status pass, 2026-10-29: Home and Bricks showed working while nothing ran).

### Added

- **Bots | Threads switch** (`botsSwitch`, off by default; tasks v2): a segmented switch at the top of the list and in the phone drawer, remembered per device (`radar-sidebar:list-mode:v1`); switching never navigates. **Bots** reads orchestrator-mode `bot_tasks`, refreshed on the bots push signal with a 60 s poll fallback: Needs you on top (the count opens every decision; a phone lists them all, so any decision is two taps), then each bot in roster order with a still face, name and summary, its tasks (needs and open work always shown, waiting folds after three, Done today by real local completion date, quiet bots collapse), a dev chip, a desktop hover peek, and Unlinked work and Not filed sections. Titles use `dir="auto"` and bidi isolation. A row opens the task's conversation thread; a bot's name opens its coordinator. An older core without `bot_tasks` shows one line and a Show threads button. **Threads** lists every thread, leaving bot chats and their workers out while `botsPage` is on. Visual harness: `npx vite --config harness/vite.config.ts`.
- **Bots on the Bots page** (`botsPage`, off by default): with the bots-page plugin, bots live on their own page. The list then leaves out every bot coordinator and worker and shows no bot shortcuts, deck or saved bot asks; threads waiting on Salem outside the bots keep the Needs-you lane. Off restores the previous bot surfaces.
- **Hidden workers** in the view-options panel (off by default, remembered per client as `radar-sidebar:show-hidden:v1`) lists the worker threads the bot plugin hides after relaying their result, dimmed with a "hidden" chip after their visible siblings, under their bot or in their family. A hidden row's menu offers **Show thread** and a visible worker's offers **Hide**; hidden rows never enter Pinned, Needs you, status filters or counts.

### Fixed

- **Hidden workers** showed nothing: bb's sidebar feed leaves hidden threads out. With the option on, Radar now lists each feed and roster project's hidden threads itself (`sdk.threads.list` with `includeHidden`), keeps the hidden workers the feed lacks, and refetches every minute, on window focus and right after Show thread or Hide. Off, it fetches nothing.

- A `grouping` plugin setting (**Group threads by**: `time`, `project` or `section`, default `time`).

### Changed

- The view-options panel is three short rows with no headings: status chips (Any, Live, Waiting, Unread, Pinned), **Archived** and **Hidden workers** toggles, and Collapse all / Expand all. **Pinned** is an ordinary status chip, remembered like the others. **Archived** adds archived threads to the active ones; an older stored archived-only choice reads as Archived on, and its filter pill is now "Archived".
- Grouping moved from the panel to the `grouping` setting, and row density comes straight from `defaultDensity` (now labelled **Row density**); touch screens stay compact. Choices a client stored for either (`radar-sidebar:grouping:v1`, `radar-sidebar:density:v1`) are no longer read.
- The Needs-you lane is the one bot surface in Radar. The bots' saved Needs items (decisions, reminders, deadlines and the new **alerts**) now render at the top of the sidebar list, above the threads waiting for an answer or approval, instead of on the Crew page.
- A Needs item may carry the bot's recommended reply (`recommend`): it is the first, primary action, opens the item's thread and seeds an empty composer draft with the full text. `subject` (the bot plugin's dedupe key) and the `alert` kind are optional, so older bot servers still parse.
- An alert leads with an exclamation badge and offers Seen (the same update as Done, also a rightward swipe) and Open.
- In the All view the Needs-you lane folds to one row, "Needs you · N" (open items plus waiting threads), collapsed by default so it no longer pushes the threads down; tapping it opens the lane in place and the choice persists (`radar-sidebar:needs-lane-open:v1`). At zero the row is gone. With a bot selected the lane stays open as before.

### Removed

- Smart views (the Pinned preset, saved custom views and **Save view**), the Active/Archived/All control, the archived-only view, the Group by control and the per-client density override.
- The per-thread "Attention" panel, the "Bot attention" header action, the Crew page's "Important alerts" list, the Crew page itself and its rail signal, and the ChatGPT and automation-health status readers. Alerts are plain Needs rows now and resolve themselves server-side.
- The `bot_attention`, `crew_attention_list` and `crew_attention_seen` RPCs and the `crew` branding icon.

## 0.6.4 - 2026-10-11

### Changed

- Split the thread list into focused modules with `RadarThreadList.tsx` as the composition root: `RadarListHeader`, `RadarGroupList`, `RadarWorkingDrawer`, `RadarListStates`, `RadarBulkBar`, `useListKeyboard` and `useListSettings`. Behaviour is unchanged.
- Split the stylesheet into per-area files under `styles/`, imported in cascade order from the single `app.css` entry; the build still produces one `dist/app.css` with the same rules.
- Bot context polling reads only threads that are live or have a new reply, at most four requests at a time, and pauses while the page is hidden (a return to the page refreshes at once).

### Removed

- The "Collapse quiet rows" setting (`adaptiveCollapse`) and its code: rows always keep their full layout.

## 0.6.3 - 2026-10-11

### Changed

- Project and section chip hues stay between 75° and 325°, and chips mix with the text colour in oklab rather than oklch, so a chip never lands in the red-to-amber band that means Failed or Needs you. (In oklch, mixing with a grey text colour dragged chip hues toward red; in dark mode a green chip turned orange.)
- Running work is a real blue in every theme: BB's default dark `--primary` is a near-white grey, which made the running spinner and word look like a muted Held or Queued. Running now uses `--radar-running`, a blue mixed toward the theme's `--foreground` for contrast in light and dark.
- Rows drop one leading status emoji (🟢 🟠 🔴 ✅ ❌ ⏳ …) from the shown title; tooltips, accessible names, the rename field and the hover card keep the full title. Titles with mentions keep bb's own rendering.
- Swipes are harder to trigger by accident: a gesture becomes a swipe only once sideways travel passes 12px and is 1.5× the vertical travel (a diagonal scroll stays a scroll), a finger arms at 40% of the row (at least 64px), and a quick flick commits only after the gesture has armed once.
- The Waiting filter means Needs you only (a question or approval); held and queued messages no longer count.
- Group headers read "2 unread · 4" instead of a blue dot and two bare numbers; narrow sidebars drop the word "unread".

### Removed

- Double-click no longer renames a row (it misfired); rename from the ⋯ menu, the context menu or a swipe.
- The bot and Crew "Queued" state, which the Held change left unreachable: queued work only runs behind a running turn (Working) or a pending question (Needs you).

## 0.6.2 - 2026-10-11

### Changed

- A message parked on an idle thread is **Held** (muted pause icon, HELD, tooltip "Message held until you send it") instead of Queued. BB reports both as queued work, but only a message queued behind a running turn will run on its own. Held threads are not live: they leave the Working drawer and the live filter and counts, sort by their latest attention like idle threads, and read as idle for bots and Crew. A message queued behind a running turn keeps the grey clock and QUEUED.
- Queued work no longer makes a thread live on its own, failed queues included; running work and pending questions or approvals still do.

## 0.6.1 - 2026-10-11

### Changed

- Working drawer rows fit the drawer: the spinner or clock stays, the status word and model/thinking chips go, and each row keeps its title on one line with the project chip and the full time on one line below.
- Desktop hover shows a single ⋯ (More actions) instead of a strip of pin, rename and archive buttons that covered the row's text and took clicks meant for it. Those actions stay in the ⋯ menu, the context menu and swipes; touch layouts are unchanged.
- Went-live times survive a page reload: they are kept in `sessionStorage` (`radar-sidebar:went-live:v1`, at most 500), so a refresh no longer sorts every live thread as just started.

## 0.6.0 - 2026-10-11

### Removed

- The `loudUnread` setting: unread rows no longer have a loud treatment to turn off.
- Remove the in-list Crew view (no longer reachable), its job feed and roster helpers, the unused Jev ask classifier and answer resolver, and the frozen "Reply seen, not confirmed" marker those left behind.
- Retire the Crew Bot coordinator: its work board, outbox, shadow pilot, agent tools and `bb crew` commands. ChatGPT coordinates the bots through the BB Bots connection. Existing `crew_*` tables stay in the plugin database, unused.

### Changed

- One colour per meaning. Blue = running (the spinner, one pulsing icon for background agents, commands, workflows, goals and plan mode, and the working-draft and live rollup dots), green = done (static check and DONE), amber = needs you, red = failed, muted = queued (a clock and a muted QUEUED, with no glow). A tinted row with a left bar means act on it: only needs-you and failed rows are tinted.
- Plain unread rows lose the green wash and left bar and keep a bold title plus the unread pip. A row showing DONE shows no extra pip.
- The 3px left bar carries state only. Selection is a tint plus the checkbox; a row open in a split pane gets a thin mark on its right edge instead of a second stripe.
- Rows never change height when their state changes: the adaptive fold is decided when a row appears (and again only when the setting or density changes), and no longer animates.
- Rows don't move under the pointer or a finger. While the list is hovered, touched, or for 600ms after a touch or scroll ends, rows keep their order and update in place, and new threads join the end of their group. The new order lands after about 400ms without pointer movement. Dropping a thread onto a section still moves it at once.
- A live thread sorts by when it went live instead of the current time, so it no longer keeps floating to the top.
- Less motion: the badge strip pops in once when a row appears instead of on every status change; status words never blink; each row has at most one loop (spinner, icon pulse, or the needs-you/failed glow).
- `adaptiveCollapse` now defaults to off, keeping every row a fixed height.

- Redesign each bot's Attention panel: tone-coloured cards with kind, age and due chips; one primary action per card; bot fields shown as lines; long updates clamped behind Show more (a clamped update is never auto-marked seen); Mark all seen; folded Later (soonest first, next date), With the bot and paged compact History.

- Defer offscreen row contents and inactive More menus, retaining lightweight links, measured heights, keyboard navigation and native bulk actions. Suspend offscreen model requests and gestures, and rebind swipes when a deferred row becomes visible.

- Use BB's shared thread-action menus on desktop and mobile, including actions contributed by other plugins such as per-thread notifications. Replace the retired sidebar action hook with public navigation and thread APIs; retain BB's archive/delete confirmation and Undo flows for shortcuts, swipes and bulk actions. Require SDK 0.6.37.

- Rebuild Crew as a read-only overview: pending approvals and the Needs You list, then one card per bot with state, machine, context ring, live or blocked workers (hidden included), latest reply and ChatGPT's instructions today. Old failures are counted, not listed. The header shows ChatGPT's connection and alert-watch deadline.
- The Crew rail icon shows a count of what needs Salem, or a dot while bots work.
- The bot row starts with **All** instead of a house icon, so it is not mistaken for BB's rail Home.
- The working spinner no longer freezes while BB is busy (for example rendering or streaming a long Bricks thread): it now rotates an HTML wrapper on the compositor instead of animating the SVG on the main thread.
- Visual pass on bot faces and status: faces now fit their frame, so rings no longer cut through them and badges sit in the corner instead of on an eye. Each state has its own expression (calm, busy, asking, crossed out, asleep). "?" badges are bright amber with dark ink so they read on orange and yellow bots, and queued and handover rings are easier to tell from working. Bricks loses the bars that read as teeth; ERBareeq's bolt moves clear of its eyes. Crew cards wear the same expressions, and shortcuts are a little larger on desktop while all six still fit a phone drawer.
- A bot's ask comes from its open decision or urgent Needs You item instead of Crew requests.

- Use BB's native navigation rail. Move bot shortcuts into the thread-list header, preserving bot scopes, visibility, worker filtering and hover details. Remove retired SDK navigation APIs and shell layout overrides; update the development SDK to match the installed host.
- Give Crew a dedicated group icon in BB's native desktop and mobile rail, and keep its destination out of the bot shortcut bar.
- Light unread bot rail tiles blue independently of activity or attention. Use neutral selection, clear !/? badges and distinct activity rings; context and worker counts move into details.
- Keep idle faces plain; distinguish failed/input badges, running/queued/handover rings, unread lights and unavailable outlines. Every state has an accessible label, description and relevant hover-card action. Separate queued work, handover and unavailable coordinators from working and idle; keep failures and questions visible after reading.
- Reconcile Radar-captured Crew decisions after a newer human answer and coordinator acknowledgment, using Jev with a 0.8 threshold over the conversation and preceding questions. Retain delayed answers and acknowledgments, exclude nested worker output, and refresh old negative verdicts. Unrelated replies, unresolved questions, manual reminders and automation asks stay open. Preserve concurrent Snooze/Done changes and Undo on the same reply; retry failures and history limits after five minutes.
- Rebuild Crew as an ask inbox, a stable bot roster and flat recent history. Complete questions open their source, check circles mark Done, and clocks open Snooze. Preserve in-place six-second Undo, collapse snoozed asks, expose due/overdue and reply-seen markers, and offer inline Retry. Context warnings and full hover details remain available; visual status text no longer pulses. Show/hide bots through an on-demand visibility control.

- Fold the thread list header into one row: the search field and a view
  options button. Status chips, smart views, Active / Archived / All,
  grouping, density and collapse-all open in a panel under it. While a
  filter narrows the list, a removable pill per filter shows under the
  search. Density is hidden on touch viewports, which are always compact.
- Show a bot or crew scope as a removable pill under the list header. A bot
  pill's name opens its coordinator; its X clears the scope. BB owns New
  thread and the back/forward controls. Time groups lose their clock icon,
  and touch lists tighten the space around group headers.
- Hover the Working drawer's header for a peek at every running thread:
  what it last said and did, its phase, steps, todo progress, run time and
  context use, with flags for stalls, failing commands, a nearly full
  context or a waiting question. Click one to open it. Digests are built on
  the server, so the card stays light over a remote connection.

## 0.5.2 - 2026-10-04

### Fixed

- Keep BB's sidebar toggle and the updates chips inside the navigation rail.
  The desktop toggle was offset past the rail to clear the traffic lights,
  and the updates chips wrapped out of the footer column.
- Give the updates chips a taller cell in the narrow rail. The project
  tiles keep their size. The destination list scrolls in a shorter stack
  so the footer can use the height it needs. The same separator that sits
  above the project icons also sits above Show labels and Customize.
- Keep the thread list responsive while agents run. Each sidebar update
  re-rendered every row, even when only one thread had changed. Now only
  the changed row re-renders. The minute clock now refreshes only rows
  whose time label moved.
- Unmount rows in a folded group or family once it finishes closing.
  Folded threads no longer cost rendering work or pull-request lookups.
- Stop the sidebar toggle alignment from 0.5.1 slowing down all of BB.
  Its `body:has()` rules made every DOM change restyle the whole page,
  even with the rail off. That covered each streamed chunk and each
  tooltip or menu opening. The rail now renders its overrides for BB's
  sidebar as `<style>` elements in its own markup, applied only while it
  is mounted. It no longer uses `:has()` and never writes to BB's
  elements. Computed styles are unchanged.
  In a 20,000-element benchmark, a chat update drops from about 6.8ms to
  0.35ms, and a tooltip from about 5.8ms to 2µs.
- Lighten the navigation rail. Its height reserve is now a rule scoped to
  the sidebar rather than a custom property on the page root, which cost
  a full-page restyle on every resize frame. Thread updates no longer re-render its destinations
  and project tiles unless something they show changed. Scroll updates
  for its scroll thumb run once per frame.

## 0.5.1 - 2026-10-04

### Fixed

- Align BB's sidebar toggle with the navigation rail's icon column in narrow,
  labelled and mobile layouts. The override releases when the rail is off
  or the desktop sidebar is collapsed.

## 0.5.0 - 2026-10-04

### Added

- Optional **Navigation rail** (`railNav`, default `false`) beside the Radar
  thread list on desktop and mobile, retaining the published plugin identity
  and the existing navigation above the list when off.
- Project monogram filters, Home to show every project, desktop tooltips with
  shortcuts and tallies, keyboard traversal, and destination arrangement menus.
- Experimental **Labelled rail** (`wideRail`, default `false`), requiring
  Navigation rail and a recognised host shell. Sidebar expansion derives
  from the rail widths and preserves the thread list's room.
- Scoped host footer and Customize layouts that release on deselection,
  setting changes, Settings, and offcanvas collapse; reduced motion and
  mobile safe-area support.
- Narrow-list status chips fold at 284px, retaining accessible labels.
- CSS cascade guards and project-scope persistence/lifecycle regression tests.

### Fixed

- Home clears the project filter without creating a thread; New thread keeps
  BB's original action and does not clear the selected project.
- Turning the rail off restores every project while remembering the filter
  for later; an independently selected list offers its own clear control.
- Project tiles sort by real activity rather than read timestamps, with live
  work ahead of idle projects.
- More focuses its first enabled destination so keyboard traversal works
  immediately, in both navigation layouts.
- Entering a compact viewport clears visible and pending desktop tooltips.

## 0.4.1 - 2026-10-01

### Changed

- Large sidebars do less repeated work: date formatting and family
  traversal are cached, and requests and gesture handlers inside folds
  pause while hidden. Fold state and summaries stay reactive.

### Fixed

- The touch nav lays its icons out as a row across the top instead of a
  tall centered column, so the thread list starts near the top on phones.
  Icons wrap to a second row only when more arrive than fit.
- One-line thread titles no longer collapse to zero width on narrow rows
  with a status badge: the project chip shrinks first behind its ellipsis,
  the title keeps a 40px floor, and the time shrinks with an ellipsis
  instead of sliding under the badge.

## 0.4.0 - 2026-10-01

### Added

- **Swipe actions** (`swipeActions`, default `true`): swipe a thread row left
  or right to act on it, with one finger on a touch screen or two fingers on
  a trackpad (a Mac, or an iPad with a Magic Keyboard). Each side is
  configurable (`swipeRight`, default mark read / unread; `swipeLeft`,
  default archive / unarchive) from: mark read / unread, pin / unpin,
  archive / unarchive, open in split, rename, more actions, delete
  (host-confirmed), or nothing.
  - The row tracks the input, a colored pill grows from the edge with its
    icon growing alongside, and the icon pops when the swipe arms (a third
    of the row by touch, over half by trackpad), with a short haptic tick
    where supported. On release a spring carries the input's speed home, so
    a flick flows into the settle; a swipe that rests before release carries
    no speed. The pill keeps the label of what was done while it closes.
  - Archiving (or unarchiving from the Archived tab) slides the row away and
    folds its space before the host acts; on the All tab the row stays and
    springs back, and so does a thread with replies, whose archive the host
    confirms first.
  - Trackpads report no lift-off, so a trackpad swipe stopped short of
    arming rests open with its action as a button, as in Mail on a Mac:
    click it to act; press elsewhere, scroll or press Escape to close; move
    again to carry on. One row stays open at a time. A swipe keeps following
    after the row slides out from under the cursor, and the momentum tail
    after a release is swallowed.
  - Vertical movement stays a scroll, the host drawer does not react to a
    row swipe, releasing a swipe never opens the thread, and a mouse's
    clicks, drags and Shift+wheel are unaffected. A sideways wheel step of a
    whole notch (a tilt wheel) is left to scroll too: a trackpad eases in
    with small steps, and only that starts a swipe.
  - Opening a row by trackpad closes any other row left open, and Escape
    closes an open row without also clearing the search behind it.

### Fixed

- Jump shortcuts (⌘/Ctrl+1–9) skip rows hidden in a folded family or
  collapsed group, so the numbers follow the rows on screen. A search or
  status filter that forces a fold open numbers its rows again.

## 0.3.0 - 2026-09-30

### Added

- **Two-line titles** (`twoLineTitles`, default `false`): long thread titles,
  including mentions, wrap before truncating. Project chip and time stay
  beside short titles when they fit, or wrap below aligned with the text.
  Applies in both densities. Hover actions move to the row's last line of
  plain text, off a wrapped title and clear of the PR badge. Rows use taller
  offscreen height estimates, and the row-height settings (`defaultDensity`,
  `twoLineTitles`) are remembered per client so the first paint uses them
  before settings finish loading.
- Tests use jsdom storage explicitly so Node 26's native `localStorage`
  does not cause preference and sidebar tests to fail.

## 0.2.1 - 2026-09-29

### Fixed

- Folding groups or families clears hidden selections and keyboard targets,
  and restores focus when the focused row disappears.
- Group status prioritizes failures and input waits over running work, counts
  each descendant, and excludes queued or blocked work from running counts.
- Folded-family status describes only hidden descendants, excluding the parent.
- Mounted rows react to changes in celebration, hover-card and adaptive-collapse
  settings, and reuse unchanged provider records to preserve row memoization.
- Navigation follows BB's live order and visibility hook and delegates saves to
  host actions, removing duplicate preference fetches, races and merge logic.
- Section grip drags move the selected threads together and report partial
  failures. Keyboard section dragging works and exposes its grip to assistive
  technology while project sorting retains its own keyboard behavior.
- Archive shortcuts and bulk actions leave completion feedback to BB, which
  may require confirmation before archiving a family.
- Opening a row menu closes its hover preview and cancels pending previews.
- Time buckets use local calendar boundaries across daylight-saving changes.

## 0.2.0 - 2026-09-29

### Added

- Create sections directly in Radar's section view with **New section**:
  inline naming, keyboard cancellation, pending-state protection and retryable
  error feedback through BB's section API.

### Changed

- Update to BB 0.44 navigation API: use host sidebar navigation hooks, split
  drag handles, and support dedicated skills panel actions.

### Fixed

- Keyboard shortcuts no longer take over the rest of BB. They stay out of
  text fields, open dialogs and menus and controls outside the list, ignore keys another handler already
  handled or that carry ⌘/Ctrl/Alt, and no longer swallow arrow keys when
  the list is empty. Enter keeps its native behaviour on links and buttons;
  Space folds a focused thread family without taking over nested buttons.
- Arrow navigation moves DOM focus with the highlight, so archive, pin and
  selection shortcuts act on the displayed target rather than a stale row.
- Mark family read includes the selected child and its descendants, not just
  its root and siblings.
- Text and status filters reveal matches inside collapsed groups without
  overwriting saved fold preferences.
- Archived pagination stays available when loaded threads do not match the
  active filters.
- Empty sections remain visible as drag-and-drop destinations, including
  when there are no threads or the current filters match nothing.
- Execution details refresh for new runs and newer activity, including rows
  returning from a filter, without stale requests overwriting the cache.
- Completion celebrations expire despite intervening thread updates and
  overlapping completions; pending timers are cleared on unmount.
- The Pinned smart view now filters to pinned threads instead of just
  resetting the filters, and "Save view" only appears when a filter is active.
- Selection is pruned to rows the list still shows, so bulk actions can no
  longer hit threads a filter has hidden. X toggles selection from the
  keyboard, and dragging a selected row now carries the whole selection.
- Bulk pin, bulk mark-read and the pin shortcut report failures instead of
  announcing success, and pin errors from the row and peek card are shown.
- Saved smart views are validated on load, so a corrupt entry no longer
  crashes the list.
- The filtered-count label no longer includes hidden helper threads.
- The preference migration is retried on the next launch when a key could not
  be moved, instead of being marked done.
- Menus: Home focuses the first item and End the last; the More popover no
  longer uses invalid menu/list roles.
- Renaming a thread is no longer overwritten when its title changes
  underneath you.
- Threads whose parents form a cycle no longer disappear from the list.
- Thread rows skip re-rendering when nothing they show changed, and the
  filter box no longer blocks typing on large lists.
- Removed about 1,600 lines of unused UI code and the unused `zod` and
  `@radix-ui/react-checkbox` dependencies.
- BB now shows the radar icon for the plugin. `bb.branding.icon` named an icon
  BB's own set does not have, so BB fell back to its default; it now points
  at `assets/icon.svg`.

## 0.1.0 - 2026-09-28

### Added

- Activity-grouped thread list: Today / Yesterday / Previous 7 days / Previous
  30 days / Older, keyed off real activity rather than last-read time, so
  opening a thread never floats it to Today.
- Group by project or by section, with sticky headers, expand/collapse all,
  and drag-to-reorder projects.
- Nested thread families: indent guides, gutter folding, and a folded summary
  that rolls up hidden counts, unread state and the loudest hidden status.
- Attention system that separates working, needs-you, failed and
  finished-unread by icon, status word, wash, accent bar and motion; a
  one-time check pop when a thread finishes.
- Per-row provider icon, model and thinking chips (shown only while a thread
  is in flight), pull-request badges, and click-to-copy branches.
- Hover peek card with the initial goal, branch, PR and a stacked
  context-window meter with an auto-compaction marker.
- Smart views: save the current query, status filter and lifecycle as a named
  one-click preset.
- Status filter chips (all / live / waiting / unread), multi-select with bulk
  archive, pin and mark-read, full keyboard traversal, and comfortable or
  compact density.
- Navigation that follows BB's own server-synced sidebar arrangement, so
  arranging destinations in either surface carries over.
- Six settings: five that turn down the louder visuals, and a default row
  density.
- A one-time migration of preferences from the `codex-sidebar:` era.

### Bot attention consistency

- Separate unread chat from saved updates across shortcuts, cards and hover details.
- Reveal saved attention when selecting a badged bot; show unavailable attention explicitly.
- Cover read, resolve, reload and active-worker states with regression tests.

### Navigation performance (2026-10-18)

- Keep row action callbacks stable across host route updates, while using the latest committed navigation and SDK.
- Reuse unchanged bot rosters so polling does not rebuild sidebar groups.
- When Bots owns the bot UI, skip the all-project activity census unless Hidden workers is enabled. Bot rail/deck activity and hidden-row discovery still use the independent census.
