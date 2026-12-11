---
title: Ask ARGUS
summary: Asking questions from workspace records, access information and the user guide; document hierarchy and Confluence walkthroughs, checking answers and revisions, confirmed proposals and mobile use.
keywords: [diagnose, diagnosis, fault, troubleshoot, root cause, symptom, where is, floor plan, hierarchy help, document navigation, WP, unfiled, confluence import, folder, revision preview, search help, ask, ask argus, attach, attachment, file, screenshot, upload, paperclip, rate, rating, feedback, thumbs up, thumbs down, not useful, wrong answer, chat, voice, speak, microphone, hands-free, orb, repeat, slower, show the source, interrupt, read aloud, phone, mobile, assistant, ai, question, answer, conversation, propose, proposal, apply, discard, create with ai, help, how to, register from a photo, dictate, transcribe, document from a photo, who has access, permissions]
order: 110
---

**Ask ARGUS** answers questions in your own words, in any language, from the workspace's equipment, tickets,
documents, the text of attached files, who has access, and this guide. It looks only in the workspace you are
in (and what is shared with it), and finds only what you may read yourself.

## Equipment belonging to the active workspace

Visibility and ownership are different. A shared record can be read here while belonging to another
workspace. For example, in the ELI-NP workspace, "I want the MOXA of ELI-NP project" or "Le MOXA del
progetto ELI-NP" restricts equipment and knowledge searches to records owned by that workspace. A local
record flagged shared remains included. Shared equipment from another facility is not counted as local
inventory, even if its name or manufacturer matches. The lookup trace shows `scope: workspace`.

If no local record matches, the answer should say so and offer a broader search. An explicit request to
include shared records or compare workspaces keeps the search over accessible shared records; it grants
no access to private equipment in another workspace. Without an explicit ownership request, the existing
search remains available: local objects first, followed by accessible shared objects. Shared models or
manuals opened through a linked record are supporting context, not evidence of another local unit.

## Ask

1. Open **Ask ARGUS** and ask: "Which ion pumps are on the linac?", "What went wrong with the gun vacuum
   before, and how was it fixed?", "How do I export a workspace?".
2. You see the **lookups** as it works (*Searching equipment*, *Reading what is written*, *Opening a record*).
   Each record key in the answer opens its record.
3. **Follow up** in the same conversation ("which of those are in AC1?"): earlier turns are its context.
   **New chat** starts afresh. Conversations are kept, for you only.

## Diagnose a fault

Describe what you see, not what you think broke: "Since last night the data hall dashboard shows no temperatures
and the UPS panel says no data", "No Wi-Fi on the east side of the reading room". Ask finds the equipment showing
the symptom and what still works, looks for **what they all share** (*Looking for root causes*), then opens the
suspects: their **tickets** (the same fault before, a recent change on them), the **runbooks** that describe
them, and a ticket's **comments** (what was found while working on it). It answers with the likely cause and
why, the checks in the runbook's order, where the part is and whether there is a spare.

**Where is it?** "Where is SC-DH1?", "Show me AP-LIB-03 on the floor plan" give the rack, room, floor and
building, and a **Show … on the floor plan** button under the answer that opens the plan with it ringed. A record
without its own point on a plan is shown where its rack (or room) is, and the page says so. "Where is SC-DH1 with
respect to the UPSs?" places them all: each in its colour, a dashed line from the first to each other one with
the distance in metres, and which way (*50 m east*) — when they are on the same plan and the plan is placed on
the map; otherwise it says which plan each is on.

## Ask who has access

"Who can access this workspace, and how?", "Who can approve documents here?", "Why can riccardo.gargana edit?":
it answers with each person and the route that gives them access (a role, a group, site-wide, area permissions,
administering the site or the installation), as **Who has access** on **Access** shows it. The whole list is
given only to those who manage access to the workspace; anyone else is told only about their own access.

## Ask about a file

**📎** next to the question adds a photo, a screenshot, a PDF, a Word or Excel file, an e-mail or a text file —
up to three per question. Each is read before you send: a photo or a screenshot by the workspace's vision model
(recorded like every model call, *AI settings*), the others on the server. The question goes with what was read,
and follow-ups in the conversation still see it. A file alone is a question too: *what does it show, and how does
it compare with the records?*

What a file says is your material, not a record: the answer says which values come from the file and which from
the records. To put what it says on a unit, ask it to propose the changes, or use **Complete from a file** on the
unit's page. A confidential file is read only where the workspace allows confidential material to be sent to AI.

An answer built from no lookups is marked as such: do not treat it as coming from the workspace's records.
When something is not found, it says what it looked at.

## Check an answer

Open the linked records and check that they say what the answer says, about the right equipment, at the right
revision or date. Lookups do not make every conclusion correct.

*Not found* can mean the information is not there, that you may not read it, or that it has not been indexed
yet. In a follow-up, give asset keys, dates and the part of the machine.

## Rate an answer

Under each answer, **👍** says it was useful; **👎** asks, optionally, what was wrong or missing. Each answer is
rated once. The rating is kept **without your name**: the question, the answer, the workspace, the model, the
ARGUS version, the client and the lookups it made (not what they returned). An answer rated not useful becomes
an **Argus Knowledge** ticket for the people who improve Ask ARGUS (the *ARGUS Knowledge feedback* workspace,
seen only by them and administrators).

In the comment, say what is wrong, the records that show it and what it should have said. Leave out secrets and
unrelated personal information.

## Let it make changes for you

Ask it to create, change or relate records: "Create screen station SCN01, composed of camera … and motor …". It
**proposes**; it never changes anything by itself.

1. It looks up the records and checks its proposals: the type exists, the records exist, the attributes belong
   to the type, the relations are allowed. New records it proposes are called `new:1`, `new:2`… so they can be
   related in the same answer.
2. **Proposed changes** appears under the answer, with a box for each.
3. **Apply** all of them or the ones ticked, or **Discard**. Applying goes through the same checks as the forms,
   your rights, and your name in the history.
4. Each then shows **applied** (with a link to the record), **failed** (with the reason) or **discarded**. A
   relation that needs a record whose creation failed fails too.

You are only offered what your rights allow you to do by hand.

## If only some changes succeed

Read each result and open what was created or changed. Correct the ones that failed and retry only those: do
not create again what already succeeded. When you apply a subset, include the creations the selected relations
need.

## Ask it how to do something

"How do I import an EPIK8s configuration?", "step by step, how do I move local workspaces to production?": it
answers from this guide, one step at a time if you like. The **Ask ARGUS to walk me through this** links in Help
start the same.

## Ask for help with document hierarchy and Confluence

Ask a question about the task, and name the workspace, page and exact control you see. For example:

- "In the ELI workspace, how do I put this how-to page under WP02 without copying it?"
- "WP01 and WP02 are our subsystem overview pages. Why is there an empty Subsystems folder?"
- "What does Unfiled documents mean, and how do I restore the imported parent?"
- "Why does WP02 show (2), but the total includes three documents?"
- "How do I open the published revision when the preview shows a draft?"
- "How do I check that the Confluence PDF was copied into ARGUS?"
- "Why is a Confluence ADF panel instruction duplicated, with an internal identifier in the text?"
- "The panels and tables look correct on localhost but not on the cloud. What should I compare?"
- "Will updating the importer repair my already-published revision?"

These are questions about using ARGUS. The assistant reads *Document hierarchy and subsystem pages*,
*Documents and the knowledge base* or *Importing data* and gives the documented steps. If your screen differs,
say which buttons are missing and check workspace, role, ownership and the deployed version. A feature in a
development branch is not necessarily available on the hub you opened.

The guide describes the interface; it does not tell the assistant which real document belongs to a subsystem.
For that decision, provide the document code and verify its scope, equipment links and source. A navigation
parent is not evidence that a procedure applies to every asset under the same name.

For an import-formatting problem, provide the source page reference/version, ARGUS document code and selected
revision, and say which installation you opened. Ask ARGUS can explain the documented checks, but an answer
in chat does not verify the live Confluence page, inspect a deployment, repair an imported revision or confirm
that every image and instruction was retained. Compare the actual pages and use the normal draft/review
controls for a correction. Do not paste credentials or service-account tokens into the question.

## Guidance is different from a change made in chat

The proposal tools described in *Let it make changes for you* concern equipment objects and their relations.
In this version, chat proposals do not create navigation folders, move document pages, run Confluence imports
or approve/publish document revisions. For those tasks, Ask ARGUS can explain the steps; use the relevant page
and its controls with your own permissions. An explanation or a chat reply saying "done" is not evidence of a
saved navigation change: reopen the document and check its location.

## Check document sources and revisions in an answer

For an answer about an operating procedure, ask: "Give the document code, source and revision/state supporting
each step, and say what you could not verify." Open the cited document to check its current published version
and installed-equipment scope. A record link opens a document; it is not by itself a link pinned to the exact
revision or passage used in the answer.

The document browser can preview a newer unpublished revision, while a Confluence import can have the state
Published without a local ARGUS approval decision. Ask ARGUS must not be used as a substitute for checking
that distinction. If the lookup does not identify a revision, ask for clarification and verify it on the
document page before relying on the instruction. Missing or unreadable records must remain an explicit gap,
not a reason to infer their contents from a WP title, icon or counter.

## On the phone (ARGUS Field)

**Ask** is a tab of its own in the mobile app.

1. Type a question, or press the **microphone** and say it: when you pause, what was heard is sent as the
   question.
2. You see the lookups while it works. Answers are formatted (lists, bold, tables), and the record keys they
   cite open the record. Follow-ups continue the conversation; **New conversation** starts afresh; **Earlier
   conversations** reopens past ones, the web's included.
3. The **speaker** under an answer reads it aloud; **👍 / 👎** rate it (see *Rate an answer*).
4. **Hands-free** (the headset icon): a spoken conversation. See *Hands-free* below.

## Hands-free

The orb at the bottom shows what ARGUS is doing, in movement and shape as well as words: a slow glow while it
waits (*Ready when you are*), rings that follow your voice while it listens (*Listening*), traces running into
the core while it looks things up (*Looking it up…*), waves leaving the core while it answers (*ARGUS is
answering*), and a still, angular shape with a message when something went wrong.

- What you are saying shows under the orb as it is heard; it is sent when you pause.
- Answers are spoken **short**: the essential in a sentence or two. The whole answer and its sources stay on the
  screen. A longer answer ends with *Do you want the details?*: say **yes** for the rest, or ask something else.
- An ambiguous question gets **one** clarifying question back.
- Say **repeat** (*ripeti*), **slower** (*più lentamente*), **show the source** (*mostra la fonte*) or **stop**.
- Silence does not end it: it keeps listening, and after a few minutes of nothing it waits for a tap on the orb.
  **End** or *stop* ends it; so does leaving the screen.
- To interrupt an answer, tap **Interrupt** or the orb. Interrupting by speaking is not possible: while the phone
  speaks, its speech recognition cannot listen without hearing the phone itself.
- A problem says which it is (ARGUS unreachable, microphone not allowed, speech not recognised) and offers
  **Retry**; the conversation is kept.
- With the phone's *reduce motion* setting on, the orb is drawn still, with an icon for each state.

Spoken questions are turned into words by the phone's speech-recognition service (on Android usually Google's,
on iOS Apple's), which may process the audio under its own terms; only the recognised words go to ARGUS.
Answers are read aloud by the phone. The first time, the phone asks to allow the microphone. Check equipment
codes in what was heard before relying on the answer.

## More than questions, on the phone

The **+** beside the question box offers:

- **Register equipment from a photo**: the camera opens on the nameplate, the form is filled from it, and you
  check and register (see *The mobile app (ARGUS Field)*).
- **Find or register by its label**: scan a QR code or barcode, read a printed serial, or type it; if nothing
  carries it, register a new unit.
- **Write a document by voice**: pick the document type and record it; the workspace's speech-to-text model
  transcribes it and the assistant writes it up with the type's template (see *Dictate a document* in *The mobile
  app*); you review the draft and what to check; the transcript is kept with it, the recording only if you choose.
- **Write a document from a photo**: photograph a page; its text is read on the phone; the photo is kept with
  the draft.

## When it is unavailable

Ask needs the workspace's AI endpoint to be set up and checked; searching what is written by meaning also needs
the knowledge index. Writing a document by voice needs a speech model. See *AI settings*.
