---
title: Equipment (assets)
summary: Registering equipment and positions, types and attributes, relations, labels and QR codes, attachments, history and provenance, bulk changes.
keywords: [new type, new schema, subtype, inherit, inherited attributes, parent type, asset preview, display name, IP name, link assets, link existing document, asset, assets, equipment, object, record, type, schema, attribute, relation, label, labels, qr code, serial, barcode, scan, history, provenance, bulk change, catalogue, position, installation, spare, lifecycle, custody, attachment, photo, video, related by meaning, duplicate]
order: 30
---

An **asset** (also *object* or *record*) is a piece of equipment, a place in the machine where equipment goes
(a **position**), or anything else worth tracking: a rack, a cable run, a software service. Every asset has
a **type**, which decides its attributes.

## Find equipment

- **Assets**: choose a type in the type panel, search by name, key, label or serial, and filter by the type's fields;
  **Map** shows the same records on the map.
- The **search box** at the top (Ctrl K / ⌘ K) finds assets, tickets and documents together.
- **Ask ARGUS** answers in your own words ("which ion pumps are in the gun area?").
- On the phone, **Scan label** reads its QR code, barcode, serial or printed nameplate; the **Assets** tab
  browses, searches and sorts the workspace's equipment (see *The mobile app (ARGUS Field)*).

## Browse an asset and its documents

The **Details** presentation keeps the type tree, a result list with pictures, and the selected object's
preview together. The first result opens automatically. Choose another object to see its details,
documents, connections or history; **Full record** opens the complete editing and administration page.
On narrower screens the results and preview stack. **Table** retains the sortable list and bulk selection.
Search and type filters apply to both presentations; the preview follows the current result page.

The browser, pickers and record heading show the stored **Name** exactly as supplied by Jira on import,
including address-only labels. A **Local alias** stays searchable but does not replace a non-empty original
name. It is a fallback when the original name is empty. Existing aliases are not deleted. Jira re-imports
retain this local alias; other importers and catalogue migrations are not covered by that preservation rule.
This changes presentation only: it does not refresh stale names from Jira or rename document titles.

The **Documents** section (previously labelled Knowledge) shows documents applicable directly or through
the product, type or service. **Link existing document** lets a document editor choose an active document
owned by the current workspace. From a document's **Link assets** control, select one or several live
objects and link them together. These are explicit document-to-object links; titles and network address
changes do not break them. Successful links appear on both records; a partly failed batch keeps only the
failed selection for retry. Use the document's existing **Links** list to remove a direct association.
Access to documents and permission to modify them remain required. These changes do not assign documents
automatically from filenames, IP addresses or similar names, and do not rewrite the Markdown body.

## Use the browser with existing imported objects

The detail browser uses records already saved in the selected workspace. Switching from Table to Details
requires no Jira re-import. A deployment of the browser changes the presentation; it does not rename the
saved objects, replace their keys, or automatically create document associations.

1. Open **Assets** and choose a type in the left tree.
2. Choose **Details**. The first object on the visible result page opens automatically.
3. Select an object in the thumbnail list. **Details** shows its available attributes and picture;
   **Documents** shows applicable documentation; **Connections** shows recorded relations.
4. Open **Comments & history** for comments and retained imported/local history. Use **Provenance** for
   the separate ledger. What was not imported is not reconstructed by this view.
5. Choose **Full record** for the complete record, or **Edit** when your permissions allow changes.

Beside the details, the preview shows what best pictures the object: its own picture (set from one of its
attachments); for a place, its floor plan; for a rack, what is mounted in it; otherwise the first picture among its
attachments. With none of these there is no picture box. In the result list an object without a picture of its own
shows its type's icon.

Names and pictures come from stored data. If Jira originally labels an object with an IP address, the
browser keeps that label. A small imported icon can look blurred at preview size; changing the browser
layout does not obtain a higher-resolution source photograph. Searching a local alias still finds the
object while the list and heading show its original name.

A document and an asset can have different names. A procedure can describe several objects, and an
object can have several procedures or manuals. Link the existing records after checking the document's
scope; a similar title or a mention in the text is only evidence to review, not an automatic association.
A procedure restricted to one device should be linked to that device, rather than every object of its type.

Local and cloud installations can contain different records, UIDs and versions of this interface.
Verify which installation and workspace you are using. Links made in a local test stay local. When
preparing batch links through the API, generate the inventory and proposed pairs in the target
installation, review them, and apply only confirmed pairs. Do not copy a local UID mapping into a
separate cloud database. There is no CSV batch-linking control in this asset preview; a separate API
script must use the same permission checks and existing-relation checks as the application.

## Register a new asset

1. **+ New → Asset**.
2. **Type**: start typing what it is (*ion pump*, *power supply*…) and pick the type. The type decides which
   attributes the form asks for.
3. **Name**, and the **Attributes** you know: manufacturer, model, serial number, inventory number… The
   **key** is made for you from the workspace's pattern (**Keys**), unless you type one.
4. **Save**.

The side panel helps while you type: the **Checklist** says what is missing or wrong (a key already taken, a
serial number another record holds, a likely duplicate) and what to answer next. With an AI endpoint
configured, **Describe it** fills the form from a sentence, a nameplate photo or a datasheet (see *Guided and
AI-assisted entry*). On the phone, **Register equipment** does the same from a nameplate photo, and can start
from a similar unit you scan.

### Its network: asked once

An IT unit (a switch, a server, a storage system, a printer…) has its network identity in one panel, **Network**
(for a managed switch or router, *its management interface*): **Hostname**, **FQDN**, **IP address**, **MAC
address** and **Management page**. Each is written once and kept one way — a MAC typed `AABB.CCDD.EEFF` or
`aa-bb-cc-dd-ee-ff` is kept as `AA:BB:CC:DD:EE:FF`, a name in lower case, an IP address as IPv4 or IPv6 — and one
that cannot be read (an IP `10.1.2`, a page that is not `https://…`) is pointed out on that field.

From them, on a new unit, **Recorded with it** says what is made beside it, ticked: **the MAC on its port** — the
model's management port when the Product Model lists one, otherwise `eth0`, an *Equipment Port* record `port of` the
unit, that cables and switch ports connect to — and **the address in the network registry**, an *Address Record* the
unit is `described by`. Untick what you do not want. An **unmanaged** switch (Managed not ticked) has no address of
its own: only its MAC is asked. When a photo or a description shows a MAC, an IP address or a hostname, they are
filled in for you to check. A MAC already recorded on another port is pointed out instead of proposed again.

Other equipment that is usually on a network (cameras, PLCs, digitizers, controllers…) offers **Add its network
port** and **Add its network address** in the same place.

### Where it is, said once

**Located in** is where the unit is. Mounting it in a rack (the rack's elevation, or a rack survey) or placing it in
a room of its own workspace (*Indoors › Place it inside*) sets it for you: one answer, whichever way it was said
(a room of the site keeps the placement only). A unit in a rack stays
located in the rack, which stands in the room.

### Fields for its domain

An IT unit is not asked the plant's free-text **Facility / System / Subsystem**, nor the engineering **product
breakdown (PBS)**: where it is, is *Located in*; whose it is, *Owning service*. Its **Condition** (new, good,
degraded…) does not repeat *Faulty*, which is a state of its **Lifecycle**. A value already recorded (by an import)
is still shown. The packages decide this (`for` / `not_for`, docs/packages.md).

## Check possible duplicates

Open a record the checklist suggests and compare its identifiers, type and location. Several units may share
a model name; a matching serial or inventory number needs a closer look.

If it is the same item, use the existing record. If its identity is still uncertain, ask the inventory
steward before creating another one. Follow the agreed naming rules and do not invent values you do not
know.

## An asset page

| Part | What it holds |
|---|---|
| Attributes | the typed values; a value maintained from a source shows where it came from |
| Relations | links to other records: what powers it, what it is part of, where it is installed… |
| Comments | notes from people |
| Attachments | files: datasheets, photos, drawings, videos, recorded notes, recorded locations |
| History | every change, who made it and when (see below) |
| Labels | its QR code, serial, barcode, inventory number and other labels: what a scan finds it by |
| Provenance | for each value, the source and the decisions behind it |
| Lifecycle & custody | state (in use, spare, under repair…), custodian, location, with their history |
| Related by meaning | records whose written knowledge is about the same thing (see *The knowledge graph*) |

It also lists the asset's tickets and the documents that apply to it (its own, its model's and its type's).

**History** shows what was imported or written there, and also, as a line each: every edit a person makes
(which fields, from what to what, for example *Manufacturer: Agilent → Pfeiffer*), every label put on or taken
off, and every file attached. Each of these also moves the asset's *last changed* time, so it shows in the
cockpit's recent activity and in lists sorted by change.

## Relate two assets

On the asset's **Relations**, add a relation, choose its kind (for example *powers*, *part of*, *composed of*,
*acts on*) and the other record (*Target asset…*). ARGUS refuses a relation its rules forbid (wrong kinds of
record at either end, too many of one kind, a loop) and says why.

A relation that a source or an installation maintains is marked as such: change its source, not the relation.

## Types and the catalogue

**Assets → Type catalogue** shows every type you can use: where it sits in the tree, what it means, its
attributes (own and inherited), the names imports know it by, and how many records it has.

The type tree beside every list (assets, tickets, documents) is **one tree** of every type the workspace can
use, wherever ARGUS keeps it. Most types come from a **package**: hover a type, or select it, to see which and at
which version (*Core objects 2.1.0*); packages are upgraded on the Packages page. A type **imported** (from Jira,
for example) is marked with its source, and one made in another workspace and shared is marked *shared*. A type
held both by the workspace and by the shared catalogue — the same package type, kept in two places — is one
entry, its records counted and filtered together.

## Make a new type

A new type is made **under an existing one**, and has every attribute of it and of the types above it; you add
only what is particular to it. For a kind of switch with a field of its own:

1. In the type tree beside the asset list, select **Switch**, then **+** at the top of the tree (*New type under
   Switch*). The form opens with **Parent type** set to *Item / … / Network Device / Switch*. (Without a type
   selected, **+** opens an empty form: choose the parent there.)
2. Under **Parent type**, **Inherited from Switch** lists every attribute the new type gets, grouped by the type
   that gives it (*from Switch*: Number of ports…, *from Network Device*: IP address…), with its kind and whether
   it is required. Name, Key, Type and the dates every object has are not listed.
3. Give it a **Name** and, if useful, a **Description**. Leave **Concrete** ticked to create records of it
   (untick it for a grouping type only); tick **Global** to offer it to every workspace.
4. Under **Attributes**, **+ Add attribute** for each field of its own: a name, its kind (text, number, date,
   choice from a list, reference to another object…), and whether it is required or unique. An attribute named like
   an inherited one replaces it for this type — the form says so; remove it to keep the inherited one.
5. **Save schema**. The new type appears in the tree under Switch; records of it are found under Switch too.

Leaving **Parent type** empty makes a root type, with no attribute but those you add — rarely what you want for
equipment.

## A unit's fields

- **Product model** is the catalogue's model of the unit: type its code as on the label (see *The product
  catalogue*). Under it, folded once a model is chosen, **Manufacturer (as recorded)** and **Model (as
  recorded)** keep what the label or an import (GLPI, a spreadsheet) wrote — filled from the model when empty,
  and what GLPI matching reads.
- **Located in** is where the unit is: a rack, a room, a hall, a building — a site's places among them.
- **Product breakdown (PBS)**, folded while empty: the segments of the PBS naming code (PBS code, PBS area,
  system, family, type, sequential number…) — names in the accelerator's breakdown, not places.

## Labels and QR codes

A label is how a unit in front of you is found: its **QR code**, **serial number**, **barcode**,
**DataMatrix**, **inventory number**, **asset tag**, **RFID** or another name it is known by.

- **Assets → Labels & QR codes** prints labels for many assets at once. A QR code opens the asset's page.
- On an asset's page, add a label by typing it or **scanning** the one already on the equipment; remove one
  that is wrong. On the phone: the asset's **Labels** section, **Add label** (the kind, then type or scan the
  value).

When anyone scans or types a value, ARGUS looks for **every record it names**, in every workspace you can
open, ignoring capital letters:

- its **key**, and a **former key** it had before a rename, a merge or a migration;
- a **label** of any kind: QR code, barcode, serial, inventory number, asset tag, an **alias** such as an old
  Service Desk address (`…/ShowObject.jspa?id=…`), an old Insight object number;
- the **serial**, **inventory** number and **MAC** written in its fields.

When nothing carries the value as written, ARGUS tries it again **without what a nameplate prints around
it**: *S/N:*, *Serial No.*, *Matricola*, *Inv.*, *P/N*, *MAC:*, or a GS1 barcode's *(21)*. A MAC is found
in any of its spellings (`00:30:53:…`, `00-30-53-…`, `0030.5337.…`), and opens the **unit its network port
belongs to** (the app says it was found through the port).

A manufacturer's code often carries several fields at once — a DataMatrix with *P/N:… S/N:…*, a GS1 string,
a web address with the serial in it. When no record carries the whole code, ARGUS tries **each piece**. A unit
found by a piece (its serial) is not opened straight away: the phone asks whether to **remember the whole
code** on it, as a label, so the next scan opens it at once. A code no record carries can be remembered too:
**Remember this code on a unit**, then find the unit. There is no need to copy the serial into a label — the
serial field is already scanned.

- One record carries it: it opens, in its own workspace (the app moves there and says so).
- A QR code carried by one record opens that record, even if another unit has the same value as a serial.
- Several records carry it — a serial on two units, an old record and the one it was migrated to (one has
  the key, the other has it as a former key or alias) — then none opens: you **choose** the one in front of
  you, with each one's key, type, workspace and identifiers.

The search boxes (on the web, *Assets* and the search at the top; on the phone, Home and Assets) find
equipment by the same names: key, name, former key, alias, any label, serial and inventory number.

## Change many at once

**Assets → Bulk changes** sets an attribute on, or retires, many records at once. It always shows a
**preview** first; above 100 records a second person approves it; it is applied, and can be undone, as one
batch.

Before applying, check the preview, the selection and the value. The batch's history is where to look when
reviewing or undoing it.

## Positions, installations and spares

A **position** is a place in the machine (a slot in the lattice, a rack position); **equipment** is the unit
installed there. Installing, swapping or removing a unit keeps the position's history: "what was installed
here on 3 March" has an answer. **Spares** show which positions they fit.

## Keep positions and physical units apart

A position identifies a place in the machine; a unit identifies the equipment occupying it. For example, the
ion-pump position can first hold serial 77120 and later a replacement with another serial.

Record the installation change and keep both units. Do not overwrite the old unit's serial to turn it into
the replacement. A control channel or IOC is also separate from the equipment it monitors or controls:
connect them with the appropriate relation.

## Shared equipment

Equipment flagged as **shared** (global) is visible in every workspace, with its attachments; only its own
workspace changes it.

## Global values and equipment classes

- **Assets → Global values**: shared lists (statuses, priorities…) used by many types.
- **Assets → Equipment classes**: the classes of equipment with no type of its own (*Other Equipment*), and
  when one deserves a type.

## Asset preview actions and machine placement

The asset preview offers **Add comment**, **Object graph**, **QR code**, **Follow** (for a signed-in person),
print/export through the existing export menu, and **Place / show on plan**. Comments are written to
ARGUS, not posted back to Jira. **Comments & history** displays retained imported/local history details;
**Provenance** remains a separate ledger view. Imported descriptions use the document sanitizer rather
than displaying source HTML tags as text. The object graph shows recorded relations, not physical geometry.
A limited Jira import may lack relation targets, so importing only cameras does not recreate a rack graph.

An asset's **Indoor** controls place it in a room/on a plan. The place's full record can receive a plan
image, SVG, PDF, DXF or DWG through **Add a plan**. Plan layers show placed records; **3D view** presents
simplified geometry based on stored placement, dimensions, floor heights and rack units. A schematic
background is not a surveyed floor plan: do not infer metre distances or precise 3D positions from its
screen coordinates. Beam-model component bindings and physical placements are separate concepts.
Only confirmed asset UIDs should be bound to reference symbols. Software, models, spare stock and
unlocated records are not automatically placed along the beamline. Keep unmatched devices unplaced
until their location or symbol association is confirmed.
