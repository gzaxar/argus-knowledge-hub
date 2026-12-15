---
title: The mobile app (ARGUS Field)
summary: Installing ARGUS Field, signing in, finding equipment by scanning its label, registering units, tickets and documents on the phone, attaching photos, video, notes and places, notifications, working offline, and withdrawing a phone's access.
keywords: [text from a photo, photo to text, gallery, export, pdf, print, share, markdown, mobile, app, phone, android, ios, argus field, field, install, apk, google play, update, sign in, pkce, argus-mobile, scan, qr code, barcode, serial, ocr, read text, nameplate, register, copy from similar, label, attach, photo, video, recorded note, audio, location, where i am, notifications, news, subscribe, offline, outbox, saved copies, cache, settings, dark mode, graph, revoke device, wipe, privacy]
order: 150
---

**ARGUS Field** is ARGUS on Android and iOS, for working next to the machine: find equipment by its label, see
what is installed, report and work tickets, follow procedures, and ask the assistant, also when the network is
poor.

## Install it and keep it up to date

- **From GitHub**: download `argus-field-<version>.apk` from the latest release of the ARGUS repository and open it
  on the phone. When a newer release is published, the app's home screen says so: **Download** gets it, and it
  installs over the one you have.
- **From Google Play**, where your facility distributes it there (internal testing first): Google Play updates it.

The two are signed differently, so a phone keeps one or the other: switching means uninstalling first.

## Sign in

The app signs in like the web app, in the phone's browser, with your organisation's sign-in (OpenID Connect with
PKCE, as the client `argus-mobile`), and registers the phone as a device. It does what your roles allow, no more.
On the Keycloak page, **Google** signs in with a Google account where the installation offers it: the same person
as with Google on the web, recognised by email. With no workspace yet, the app shows none until an administrator
gives you access. The sign-in screen links the **Privacy policy**.

For administrators: the identity provider needs the `argus-mobile` client, with an access token addressed to the
API (an audience mapper adding the web client's id). A new installation's Keycloak has it; an older one adds it
once (`docs/operations.md`, *The mobile app's sign-in client*).

### When ARGUS moves or does not answer

The app talks to the ARGUS server it was built for, or to the one chosen with the **server chip** on the sign-in
screen or in **Settings → Server** (only HTTPS servers of your organisation's domain are accepted). At sign-in it
tries the chosen server, then the last one that answered, then its default, and keeps the first that answers.
If none answers, **Continue offline** opens the app in the workspace you last used, on what the phone kept; the
sign-in is confirmed as soon as ARGUS answers again. When only the sign-in service is out of reach, you stay
signed in; if ARGUS then asks for a new sign-in, a banner offers **Sign in** without removing what the phone kept.

## Find your way around

Five destinations along the bottom (at the side, in a rail, on a tablet or a phone turned sideways), each keeping
its place — what you searched, the filters, the mode you chose — while you use another. A destination's modes are
the chips under its title; **Scan label** is in every destination's toolbar. On a phone turned on its side the chips move into the toolbar, leaving the height to the list.

| Destination | What it is for |
|---|---|
| **Home** | your own work: search (and **Advanced search**, the icon in the search box), **Scan label**, **your tickets in every workspace**, **Today**'s activities, and quick actions — **Capture by voice**, **Capture and acquire**, **Activities**, **Workspace overview** |
| **Explore** | **Assets**: the workspace's own equipment, a page at a time (**Shared catalogue** adds what other workspaces share, such as vendors and product models; choosing a type shows all of it) — search by key or name (separators do not matter: R_ANX01 finds R_ANX_01; the cross clears it), sort, narrow to a type and the types under it, and to a place (**Anywhere** → a building, a room, a rack: what is in it, however deep). **Map** (opening on the workspace's records) and **Nearby**, where the workspace has locations |
| **Work** | **Activities** (today, upcoming, done, the workspace's) and **Tickets** (open, yours or all; search; sort; narrow to a kind). The tools button: **Capture and acquire**, **Capture work by voice**, **Review items**, **Locations to review** |
| **Knowledge** | **Documents** (search the title, code and text, sort, narrow to a type and to where they stand — draft, in review, approved, published, review overdue) and the **Graph** (what a record is connected to, and what is related by meaning); **Advanced query** in the toolbar |
| **Ask** | the assistant (see *Ask ARGUS*); from a record (**Ask ARGUS about it**) the record is the conversation's context, shown above the question box — remove it to ask about nothing in particular, which starts a new conversation |

**Workspace overview** (from Home or the menu) is the workspace at a glance: the counts that need attention, the
workspace's activities needing it, equipment with most open tickets, knowledge health, open tickets by state and
recent activity. Its **Awaiting approval** and **Reviews overdue** open the documents so narrowed.

**Capture and acquire** gathers the ways to capture: scan a label, register equipment from a photo, survey a rack,
capture by voice, dictate a document. Opening it turns on neither the camera nor the microphone; the scanner's
**Other ways to capture** button stops the camera and opens it. A label typed in the scanner that is no record's
key or label lists what is named like it. With the camera refused, **Try again** asks for it once more (after a
refusal the phone remembers, only its settings can allow it).

The **menu** (top left) has your account and workspace (**Switch workspace**, **Notifications**, **Unsent changes**,
**Review items**, **Sign out**), the **Workspace overview**, **Settings**, **Help** (this guide, in the browser),
**About and diagnostics** (the version, the server, who you are signed in as) and the **Privacy policy**. Switching
workspace, server or account starts the destinations afresh.

A record opens over the destinations; **Back** returns to where you were. An equipment page has four tabs:
**Overview** (what it is, where, what is installed, what to do, its tickets and documents), **Technical** (labels —
one can be read from a photo —, attributes and references, vendor, files), **Relations** (in and out, and the graph)
and **History** (earlier installations, comments, changes); a comment being written stays while you look at another
tab, and the page opens again on the tab you left. A rack's page has **Open the rack**: its units from the top down, **Front** or
**Rear** — devices as tall as their units, shelves and what stands on them, reserved space, free units (a long run in
one row) — its 0U strips, what is said to be in it but not placed yet, and what is wrong; a unit opens its record,
and **Survey this rack** photographs it to update it. A unit mounted in a rack says **In rack …** with its units and
face, and opens the rack on it, outlined. Ticket, document and equipment pages show where their type sits
in the type tree (*Equipment › Vacuum › Ion Pump*).

## Scan a label

**Scan label** (Home), then point the camera at the label:

- it reads **QR codes**, **DataMatrix** and **barcodes of every kind** (Code 128, Code 39, Code 93, EAN, UPC, ITF,
  Codabar, PDF417, Aztec);
- **Read printed text (serial, inventory number)** takes a photo of a nameplate and reads it **on the phone**; the
  values that look like a label (the value after *S/N*, *Serial*, *Matricola*, *Inv.*, then codes mixing letters and
  digits, then long numbers) are looked up in turn, and the first record found opens. If none is found, you choose
  what to look up, or register the unit;
- **Or type the label** when the label is damaged or there is no camera.

**Text from a photo**, in the phone's text fields (a document's body, the text to rework, a ticket's details and
description, a comment, an activity's description, what you capture by voice): **take a photo** or **choose one
from your photos**, and the printed text in it is read **on the phone** — the photo is not sent — and put where
the cursor is, after what you already wrote. Check it: handwriting and poor light are read badly.

ARGUS looks the value up as a key, a former key, an alias, a label of any kind, a serial or an inventory number, in
every workspace you can open (see *Equipment*, *Labels and QR codes*). A record of another workspace opens there: the
app moves to that workspace and says so. When several records carry the value, you choose. Only an ARGUS link opens
directly; another web address on a label is looked up as a label, never opened.

## Register equipment

Menu → **Register equipment** (or **Explore → Assets → +**, **Capture and acquire**, or **Ask → + → Register equipment from a photo**):

1. **Photograph the nameplate**: the values read from it are proposed, each to take or leave.
2. Or **Copy from similar equipment**: scan (or read, or type) the label of a unit like this one; its kind, name,
   manufacturer, model and other attributes are filled in for you to edit. Its serial, inventory number and labels are
   never copied: this unit has its own.
3. **QR code on its label**: scan the new unit's own QR code; it becomes its label.
4. **Check** runs the checks (duplicates included), **Register** creates it, and the nameplate photo is attached.

A unit is never created from a scan alone: you check the values and register.

## On a record

- **Equipment**: what is installed (or where it is installed), connections, open tickets, documents, attributes,
  **Labels** (add one by typing or scanning, remove one), files, comments and history, and **Related by meaning**.
  **Edit** changes its attributes; the change shows in its history.
- **Tickets**: comment, move it through its workflow, edit it, attach files.
- **Documents**: the revision to work from, said before its text (a draft is never presented as something to work
  from); the draft's workflow (**Edit draft**, **Send for review**, **Approve**, **Publish**, **Start a new
  revision**); files; **Related by meaning**.
- **Export** (**⇪** at the top of each of them): **Open as PDF** (in the phone's PDF viewer), **Print**, **Send
  PDF** or **Send Markdown** to mail, Drive, Files or any other app. The same files as Export on the web.

## Photos: from the camera or the phone

Wherever the app takes a photo — a nameplate when registering or editing a unit, a fault when reporting, a label
when scanning, a rack in a census, the new unit when replacing one, a page for a document — it asks first: **Take a
photo** or **Choose from photos**, so a picture already on the phone can be used. Attaching a file offers **Photo**
(the camera) and **Photo from the phone**. Ask ARGUS has both as before.

## The map and Near me

**Map** shows the located records in view: points, routes and outlines. Tap one to see what it is and open it; a
building, a hall or a room with floor plans also lists them under **Inside**, floor by floor — tap one to go in.
The **search** button finds a located record (by name, key or type) and takes the map to it, outlined in orange.
The **layers** button turns layers off and on (remembered on the phone). The round button centres the map on you.

A record's **Location** says where it is, also for a type with no position on the map (a workstation, a server):
the room it is in (tap it to open the room), **On the plan**, **In 3D** (the plan's 3D, in the app, with it selected),
**Everything in** its room, and for a place or a rack **What is in it**.

**Near me** lists what has a location around the phone (50 m, 200 m or 1 km), nearest first; the **map** button
beside each one opens the map on it.

## Floor plans and the compass

A floor plan opened on the phone (from a record's **Indoors**, or a place's plans) zooms and moves with two
fingers. It shows what is placed on it, also on the plans of its rooms (lighter), racks as squares; tap a pin to see
what it is and open it. Opened from a record, it starts on it: its pin is red, bigger and named — or, when it has no
point of its own, its rack's or its room's. The **3D** button opens the plan in 3D in the app: one finger turns, two
zoom and move; tap something to see it, and its name to open it; **Move it** as on the web. A plan placed on the map has a **dial**: true north on the drawing, and the way the phone faces by its
compass. **Turn with me** keeps the way you face at the top. If the compass is unsure it asks to be calibrated
(a figure of eight); near magnets and steel trust the plan over the arrow. See *Maps and locations*.

## Attach a photo, video, note or place

**Attach** on a ticket, on equipment, or on a document's draft (**Attach to the draft**) offers:

- **Photo**;
- **Video** (up to 3 minutes);
- **Recorded note**: record, then **Stop and attach**;
- **Where I am**: your position and its accuracy, as a location file. The app asks for the location only when you
  choose this; it never follows you in the background.

Tap an attachment to open it: a photo in the app, a location in the maps app, a video, a note or a PDF in the phone's
own apps. Location data embedded in photos is removed by the server.

## Write documents on the phone

**Knowledge → Documents → New document**, or from a record (**Write a document about it**). **Ask → +** also starts one by voice or from
a photo of a page; **Tidy with AI** writes rough text up (see *Guided and AI-assisted entry*).

**Rework from raw text** (the wand on **Documents**) turns notes, an e-mail, a dictation or a photographed page into a
draft that follows the type's template, as on the web (see *Documents → Rework from raw text*). Paste the text,
say when it was written or that it was written now, pick the type (the template that applies is shown), and
**Preview**: nothing is saved. Then **Draft** to edit, **To check** for what is missing, deduced or contradictory
and the records it names, **Original** for the lines used. **Save as draft** makes a draft that goes through
review as usual. A document started from a photo offers **Rework with the type's template**: the photo goes with
the draft. On a document with nothing open, **From raw text** makes its next revision.

**Dictate a document** (the microphone on **Documents**, or **Ask → + → Write a document by voice**): pick the type,
speak, stop. What you said is transcribed by the workspace's speech model and written up at once with the type's
template, for you to review in **Draft** and **To check** before saving. **Dictate more** adds to it. The transcript
is kept with the draft as its source; the recording too only if you tick **Also keep the recording with the
draft** (off by default). A dictation counts as written now: confirm the date before saving. Check names, codes
and numbers in what was heard.

## Notifications

**Settings → Notifications**:

- for each workspace you can open, **New tickets**, **New and published documents**, **New equipment** (off until you
  choose them), besides the tickets you reported, are assigned or watch;
- **Show news on this phone**: the app checks for news about every 15 minutes while closed on Android, and when the
  system allows on iOS, and shows each as a phone notification; tapping it opens what it is about. Turning it on asks
  the phone's permission; news from before is not shown again.

The bell on **Home** lists your notifications from every workspace, each with the workspace it is from; tapping one
opens it there. **Follow** (the bell icon on a piece of equipment's or a document's page) tells you of each change to
it. While the app is open it checks every couple of minutes. You are never told about what you did yourself, nor
about what you may not read. Until **Show news on this phone** is on, Home offers it.

## Working offline

- Records you open are kept on the phone, **encrypted**, and shown when ARGUS cannot be reached, marked as a saved
  copy. A copy older than 7 days is no longer shown, and is removed.
- What you just saw is shown again for 45 seconds without asking ARGUS (switching tabs, going back); a change you make
  is always followed by the fresh record. Pull a list down to refresh it.
- Changes made offline (tickets, comments, attachments, registrations) wait in **Unsent changes** (menu), encrypted, and
  are sent in order when ARGUS is reachable again. A change is only a fact once ARGUS accepts it; the outbox says if
  one was refused, and why.

**Settings** also has the theme (system, light, dark), **Show keys** (off: equipment and documents by name and title
only) and **Remove saved copies** (unsent changes are kept).

## Signing out, and withdrawing a phone

**Sign out** removes from the phone everything ARGUS saved: the session, the saved copies and the files waiting to be
sent. If there are unsent changes, the app lists them and asks first.

An administrator, or you, can withdraw a phone by **revoking its device** (or ending your sessions at the identity
provider). The phone is signed out and its saved data removed **the next time it reaches ARGUS**. A phone that stays
offline keeps its encrypted copies until then, and stops showing them after 7 days: revoking is not an instant remote
wipe.
