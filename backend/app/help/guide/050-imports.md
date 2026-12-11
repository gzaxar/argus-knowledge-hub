---
title: Importing data
summary: Importing equipment, tickets and documents; Confluence whole-page summaries and included excerpts, source checks, re-import limits, schedules and mapping.
keywords: [ADF panel, duplicated instruction, internal panel ID, panel fallback, import fidelity, local versus cloud, Confluence summary, automatic summary, whole-page summary, summary_missing, ai_endpoint_unavailable, excerpt-include, included excerpt, excerpt_missing, nested tables, merged cells, rich tables, table colours, table colors, horizontal scroll, word wrapping, native import, confluence cloud, confluence contents, table of contents, section links, document owner, document status, table images, emoji, panel colours, confluence authentication, source metadata, source version, file viewer, missing attachment, imported parent, published import, dokuwiki, wiki, wiki.infn.it, namespace, schedule, scheduled, nightly, every day, every week, run by itself, confluence page link, share link, short link, prerequisite, missing package, install the catalogue, import, imports, epik8s, values.yaml, jira, insight, confluence, git, markdown, re-run, merge strategy, mapping, catalogue mapping, channels, hardware, infer elements]
order: 50
---

Imports read another system into the workspace you are in. They do not delete records: a re-import
updates what the source says, and what a person changed since the previous run is decided by the **merge
strategy** (by default, the person's value is kept).

## Where

The workspace's **Imports** page (**⚙ Workspace → Administration → Imports**) lists saved import configurations and past
runs. **New** starts one. Choose the source:

| Source | What it brings |
|---|---|
| **EPIK8s control** | a beamline's control configuration (`values.yaml`): IOCs, devices, services, and optionally the equipment they drive |
| **Jira objects** | Jira Insight / Assets objects |
| **Jira tickets** | Jira issues, as tickets |
| **Confluence** | a Confluence space's pages, a query's, or one page and the pages under it, as documents |
| **DokuWiki** | a wiki page (such as `wiki.infn.it`) and the pages under it, as documents with their pictures |
| **Git** | files from a Git repository |
| **Markdown** | Markdown files, as documents |

Documents from **Confluence**, **DokuWiki** and **Markdown** arrive **published**, as they are at the source, unless
the import is set to **As drafts to review**: then each page is a draft with nothing published yet, and goes through
review, approval and publication like a document written here — the choice for procedures that must be validated
before anyone works from them. On a re-run, an unchanged page is skipped either way; a changed one adds a new draft
and leaves what is published until that draft is approved.

A configuration is saved with a name and can be **run again** whenever the source changes — by hand
(**Run**) or by itself on a schedule (see *Run an import on a schedule*); each run records what it read (for Git
sources, the commit).

## What a workspace needs before an import

An import writes records of the types the workspace already has; it never installs types. An **EPIK8s** or
**PBS** import needs the **Accelerator catalogue** package; Jira, Confluence, Markdown and Olog imports need
**Core facility** (every workspace made in the web app has it). If the workspace lacks it, the import stops
before writing anything and says which package to install: install it on the workspace's **Packages** page
(**⚙ Workspace** menu, top right), preview first, then import again. An import still creates the kinds its
own data names (a Jira issue type the workspace lacks), never a whole catalogue, and leaves the fields of
the workspace's ticket and document types as they are.

## A new release of an EPIK8s configuration

Run the import again, or let its schedule do it. It compares what the file says now with what the hub
holds: new records are made, only what really differs is updated, and everything else is left alone, still
naming the revision that last changed it. The job says how many records were created, updated and left
unchanged.

The file's **Control Configuration** record says which commit was read (**Commit read**) and which commit last
changed the file: its message, author, date and a link to it on the forge. From the second import on, **Changes
since the previous import** lists every commit that changed the file in between, newest first, and the job's
messages repeat them. **Target revision (gitrev)** is the `gitrev` the file itself writes, a branch or a tag,
not the commit. When the forge can't be reached, the import still runs and the commit stays in the source
reference.

What the file no longer declares, such as a renamed IOC or a changed prefix, stays unless you tick **Clear
what this file no longer declares**. Those records are then retired, each one listed in the job's messages.
Tickets and documents keep their links, and a record the file states again comes back as it was. Only records
this file made are affected: never another file's, another source's, or one made by hand. A file that
declares no IOC retires nothing. A ledger-only workspace retires records through a bulk change instead.

Keys join their parts with `-` (`BTF-ELM-BPSA31`, `BTF-DEV-libera12-BPSA11`), so they don't read as PV names.
The PV itself is on the record, under `pv`.

A BPM whose IOC lists no devices is one monitor, so the import makes one Control Device for it on the IOC's own
prefix (`BTF-DEV-libera02-BPSA31`, PV `ACC:DIA:LIB02:BPSA31`).

## One supply, several magnets

Say in the values file which magnets a channel's power supply drives, with `magnets:` on the device. It works
with or without inference:

```yaml
- name: QUAA-001
  id: 2
  magnets: [QUAA101, QUAA201, QUAA301, QUAA401]
```

- The channel gets a **Power Supply** record (one already held under the channel's name is reused), and each
  magnet is linked to it with `powers`. The magnet's page then shows its supply and channel.
- With no list, a channel of a magnet IOC (`devgroup: mag`) powers the magnet of its own name, if the workspace
  has one. Channels left with no magnet are listed together in the import's messages. A channel spelt differently
  from its magnet (`CHHTL001`, `CHTL001`) needs a list, or the same name in both.
- Magnets are found by name among the beam elements, the beam model's first. A name that matches nothing, or
  several, is reported in the import's messages and no magnet is invented.
- With a list, the file decides: a magnet taken off the list loses its `powers` link at the next import.

The supply also takes the channel's `ps:` block: maximum current and voltage, whether it is bipolar and, for a
unipolar supply, its **Output polarity** (`polarity: {mode: unipolar, sign: negative}`). The maker and model come
from the IOC's `devtype` where the import knows it (Danfysik System 8000 for `sys80it`, Hazemeyer CIT for
`haz-cit`).

## A serial converter the file declares

A Moxa that the file lists as an IOC of its own is made as a **Serial Converter**:

```yaml
nport803: {name: nport803, template: moxaNport, devtype: moxaNport, server: 192.168.192.32, nports: 8}
```

- The converter is named after the IOC, made by Moxa, with its number of serial ports. It is made in the IT
  workspace if the import has one, or else in this workspace.
- The **Access Point** for its address stays the endpoint every IOC connects to, and is `implemented by` the
  converter. An Access Point already assigned to a position gets its equipment from that position instead.
- Every serial port, P1 to P8, is made, so the free ones show too.
- A serial line names the port it probably uses: TCP port 4005 is **P5** by Moxa's default mapping. This is
  advice, not a connection. No port is attached on a number alone; a person or the IT registry confirms it.
  A TCP port beyond the declared ports names no port and is reported in the import's messages.
- Another file that reaches the same address (`values-tl.yaml` on `192.168.192.32:4004`) uses the same converter.

An element the beam model or a person already recorded is also reused by **Infer equipment and lattice elements**,
which no longer makes a second record beside it.

## Import an EPIK8s configuration, step by step

1. The workspace has the **Accelerator catalogue** (its **Packages** page). Hanging from a catalogue
   workspace, it shares that one's equipment, products and locations.
2. **Imports → New → EPIK8s control**.
3. **Configuration name**: for example `epik8s-btf`.
4. **Provider** (GitHub or GitLab), **Repository URL** (for example
   `https://baltig.infn.it/lnf-da-control/epik8s-btf.git`), **Branch** (`main`) and the path of the
   values file (`deploy/values.yaml`). **Personal access token**: only for a private repository; leave
   it blank for a public one.
5. Options:
   - **Infer equipment and lattice elements (rules)**: also make what the channels drive, which the file
     never lists: magnets and their supplies, ion pumps, cameras, BPMs, screens, mirrors… They are
     marked *inferred*; a person's later edits are kept on the next run under the default merge strategy
     (check the strategy before re-running).
   - **Infer controllers**: the controller box each IOC talks to.
   - **Link to units already in the inventory**: link a channel to equipment the inventory already
     holds instead of inferring a twin (as proposals under *Channels ↔ hardware*).
   - **Ask the AI about channels the rules don't recognise**: its answers are proposals in the Review
     queue.
   - **IT workspace for converters, servers and their ports**: optionally, a shared workspace where the
     serial converters and servers the hostnames name are made, once for all beamlines.
6. Save and run. The run page shows progress, then the counts and any warnings.

Notes:
- The workspace gets the catalogue's types automatically the first time.
- A file that is an **overlay** (such as `values-linac.yaml`, with no `beamline:` of its own) takes the
  beamline and its templates' defaults from the `values.yaml` beside it. Import the main file and the
  overlay as two configurations.

## Import Confluence pages

**Imports → New → Confluence**. Name the configuration and provide credentials for the source. The importer
supports personal-access-token authentication and an email/token mode; use the mode appropriate to your
Confluence installation. A server personal access token and a Cloud email/API-token pair are not
interchangeable. The source account must be able to read the pages and files you select. ARGUS workspace
access does not grant access to Confluence.

For a personal access token, create one in the source account's **Personal Access Tokens** settings where
available. Do not paste credentials into a document body or an Ask ARGUS question. Then say which pages:

- **A page link**: the short link from the page's **Share** button (`https://confluence.infn.it/x/YwX6AQ`)
  or the page's address. It imports that page and, with **And every page under it**, its whole subtree.
  The server is taken from the link, so the server URL may stay empty.
- **A space key** (`LNF`): every page and blog post of the space.
- **A CQL query**: whatever it selects.

The server address must include its context path when required, such as `/wiki` or `/confluence`. If a browser
link works but the import returns a login page, check the authentication mode, source account permissions and
server address; being signed in in your browser does not authenticate the importer.

Pages become ARGUS documents. Type selection checks recognised labels first, then recognised title prefixes,
then uses a fallback type. Inspect the actual assigned type after import: a folder or WP prefix is not an
automatic Work Instruction classification. The page tree becomes *child of* links between available pages.

Imported revisions arrive **Published** as copies of source material. This is not a record of a local ARGUS
review/approval decision. Check the document's source, authority and applicability before treating it as a
controlled operating instruction.

## What the native Confluence import preserves

Use **Workspace → Administration → Imports → New → Confluence** to import Confluence pages and their
attachments. The saved configuration reads the source pages directly and can be run again when they change.
The following behaviour applies to this import. Use this saved native import for Confluence; the separate
**Import from Confluence — ELI-NP** panel has been removed from **New document**. The normal document editor,
file attachments and **Import a web page folder** remain available for their own purposes.

- **Contents and section links**: a supported table-of-contents macro becomes links to headings in the
  imported body. Follow a few links after import, including nested sections where present. **Page hierarchy
  links** in the run report counts parent/child document relationships, not these links within a page.
- **Document owner**: source user mentions are resolved to display names where Confluence permits the
  lookup. Multiple mentions in the Document owner field are separated with ` - `. An unresolved mention is
  shown explicitly; check the run's user-lookup diagnostics rather than assuming the owner was blank.
- **Document status**: a supported status macro keeps its text, such as `In progress`. An unwanted leading
  `SET a STATUS` prompt is removed from the Document status table field. This source value is body content:
  it does not set the ARGUS revision's Draft, In review or Published state, and an owner mention does not
  assign an ARGUS reviewer or approver.
- **Images in tables**: successfully copied images remain images inside table cells, with their captions
  where supplied, instead of being reduced to filenames. Files that could not be copied still need attention.
- **Nested and formatted tables**: supported complex tables retain their nested grids, merged cells
  (column and row spans), paragraphs, supported colours and alignment. They are stored as sanitised HTML
  inside the Markdown body; keep that markup when editing or transferring the body. Simple tables can still
  use ordinary Markdown table syntax.
- **Responsive cell layout**: the renderer adapts supported tables to the available width and wraps text
  between whole words. Nested grids allow columns to grow for their content. A very wide table can still
  need horizontal scrolling; the import does not promise a pixel-for-pixel copy of Confluence on every screen.
- **Icons and panels**: supported Confluence emoji and panel background/border colours are retained,
  including supported panels inside preserved complex table cells. Panel text in a simple Markdown table
  remains readable, but that path can omit its background. Emoji appearance depends on the device; custom
  remote emoji, avatars and application-specific macros are not recreated. Unsupported styling and active
  content are removed.

## Confluence ADF panels and duplicated instructions

Some Confluence pages store a panel in Atlassian Document Format (ADF), together with an HTML fallback
that repeats the same content. The native importer keeps one representation rather than showing both.
Supported ADF note panels retain their purple background; info, success, warning and error panels use
supported backgrounds too. No extra **Note** heading is invented for an ADF note panel. Older Confluence
note macros have their existing presentation, which can be yellow: compare the panel with its source,
not just the word "note".

An unsupported ADF extension uses one fallback when available, otherwise its primary content without
internal metadata. This does not promise every custom colour, icon or layout from the source. Custom
panel backgrounds are limited to supported validated colours; arbitrary source styling is not enabled.
Attachments and tables still need their own checks.

If an imported page shows the same instruction twice, or the word `note` followed by an internal identifier,
compare it with the source panel. That identifier is not an operating instruction. Record the document code,
selected revision and source version, then ask an administrator to check the saved body and the deployed
importer. Do not remove text blindly: retain the intended instruction once and verify its complete wording.
Installing the conversion fix does not clean old saved revisions; an unchanged source version remains
skipped on re-import. Correct existing content through an editable draft and the normal review workflow.

## Generate a Summary during a Confluence import

For a new page or a changed source version, the native importer asks the configured AI for a short Summary
in the document's language, based on its complete converted text: paragraphs, lists, table text and later
sections. It aims for two or three short sentences about purpose and scope. The Summary is separate from
the original body and appears above it; read and check both. This does not rewrite the imported instructions.

Before importing, configure the workspace's **AI endpoint**, or the installation's shared settings in
**Administration → AI**. Enable AI features, save and press **Check endpoint**. The effective settings must
pass the check. Use an endpoint approved for the content; confidential documents need the workspace's
explicit permission and that permission is not inherited. See *AI settings* for model choices and checks.

Long pages are read in sections and their notes combined. Pictures and attached files are not read for
this Summary. Pages with too little readable text or beyond the supported size limit can have no Summary.
If the endpoint is unavailable or the reply is invalid, the page can still import: Summary stays empty and
`summary_missing` appears in the run's warnings. `ai_endpoint_unavailable` means the effective AI settings
are missing, disabled or have not passed their last check. Do not treat successful import as successful
summary generation, and do not expect copied opening paragraphs as a fallback.

A manually written Summary is retained on a changed-source import. An unchanged automatically generated
Summary can be regenerated for that new source version; editing it makes it a manual Summary. Older
summaries without generation history, including old opening-text excerpts, are retained conservatively.
Enabling AI does not fill missing summaries in existing revisions. An unchanged source version is still
skipped; correct an existing document through an editable draft and the normal review workflow.

## Include an excerpt from another Confluence page

A Confluence **Insert Excerpt** (`excerpt-include`) can refer to a named **Excerpt** on another page. The
importer reads that source with the same Confluence account and inserts only the requested excerpt at its
original position. An unnamed reference selects an unnamed excerpt. It does not import the entire source
page as another document. The source title and excerpt name are shown unless the source requests no frame.
The included text is available to the Summary generator too.

The source account must be able to read the referenced page and space. A missing or inaccessible page,
missing or ambiguous excerpt name, circular reference or supported-limit failure leaves a visible
missing-excerpt reference and an `excerpt_missing` warning. Included excerpts with their own images or
attachments currently also use that explicit fallback; their files are not copied by this feature. Check
such content at the source instead of assuming it was retained.

Changing only the referenced excerpt does not bypass the receiving page's source-version check. Installing
this fix does not restore excerpts already discarded from saved revisions. For an existing document, give
an administrator the source page, excerpt name, document code and affected revision; use an editable draft
for a reviewed correction rather than deleting and re-importing the document.

## Check imported Confluence content and files

1. Open a representative imported page in **Documents**, then **Open full document** if you need its complete
   metadata and file controls.
2. Check its title, actual document type, body, state and revision. The importer records the source page ID,
   link, space, version, author, update time and labels where the source provides them. The browser shows
   source-space information and **From Confluence** when available.
3. Check the Summary against the complete body, including later sections. It should describe the page's
   purpose and scope. If it is missing, check `summary_missing` and the effective AI settings; an old imported
   revision is not updated merely by enabling AI.
4. Follow the contents links where present and compare the Document owner and Document status fields with
   the source. Distinguish the source's status text from the ARGUS revision state.
5. Open a sample image inside a table, an image outside tables and a linked PDF or other attachment, where
   present. Check captions too. Supported Confluence file-viewer macros become attachment links; interactive
   source viewers are not copied as running applications.
6. For a nested or coloured table, compare the inner grid, merged cells, panel text and colours with the
   source. Check that complete words remain readable and that horizontal scrolling, if needed, exposes all
   columns. The Markdown editor can show HTML for these tables; inspect the rendered preview as well.
7. Compare coloured panels, especially ADF note panels: the instruction should appear once, without internal
   identifiers or a second copy of its fallback. Check the wording as well as the background colour.
8. Check included excerpts against their source and read `excerpt_missing` warnings.
9. Check the run report for summary, user-lookup, attachment-list, download, size-limit and conversion warnings. A page
   can import while a field or file needs attention. Do not infer that every source file was copied from the
   job's completion alone.

Files copied into ARGUS use ARGUS attachment links and the document's normal access checks. Open them while
signed in to ARGUS. A source-only link can still need Confluence access. If a link fails, distinguish these two
destinations and report the document code, revision and filename to the administrator; do not share tokens.

## Compare localhost and cloud before repairing an import

Localhost and a cloud hub are separate installations. Confirm the browser address, workspace, document code
and selected revision before comparing results. They can hold different copies of the same source page,
with different document identifiers and import histories. Compare the source page and source version too.

Ask an administrator to distinguish these cases:

| Finding | What to check next |
|---|---|
| The saved body contains the panel or rich-table structure, but the page does not show it | Check the selected revision and the running frontend before editing content |
| The saved body already contains duplicated instructions, internal panel IDs or flattened tables | Check the conversion and arrange a reviewed correction of that saved revision |
| A fresh conversion is correct locally but a cloud copy is not | Compare source versions, saved content and the backend/frontend actually deployed on each installation |

A merged Git pull request or a successful documentation-site build does not prove the application was
deployed. Restarting or updating the application also does not repair content already saved by an older
conversion. Preserve the document and its attachments while diagnosing the difference. Share only the
necessary source/revision details and warnings, never credentials, API tokens or a confidential source export
in a public issue.

## Re-import Confluence without losing the navigation layout

Run the saved configuration again to update the same source. An unchanged source version is skipped rather
than receiving an identical new revision; changed source pages receive another imported revision. Source
titles and type selection are refreshed during import, so review any locally edited classification rather
than assuming it is protected by manual folder placement.

The browser's **Move in hierarchy** stores navigation separately from imported parent relationships. A manual
folder or parent-page placement is retained across re-imports; **Use relationship / imported parent** removes
that override. Preserving navigation does not promise that imported body text or metadata is protected from
source updates. Keep controlled local work in the normal revision workflow and check the import strategy.

If only a subtree was imported, a parent outside that selection is not invented. Ordinary pages without a
usable parent appear under **Unfiled documents**; root WP overview pages follow the workspace's WP naming
convention. See *Document hierarchy and subsystem pages*.

Import conversion and display are separate: a renderer update can improve an existing rich table if its
body already contains the required structure. It cannot recover nested cells, colours or panels that an older
conversion discarded. A Markdown body alone also cannot supply rendering support missing from the running
ARGUS version. Check both the saved body and the deployed application when diagnosing a table.

Installing a conversion fix does not rewrite revisions that were already imported. Re-running an unchanged
source page is not a general repair command: the version check can skip its content and files. Do not delete
and re-import a document or change its source version just to force a repair.

For an older import with missing contents, owner/status text, images or file links, give an administrator its
document code, source page, revision, affected field or filename and run warning. Corrections to controlled
local content belong in an editable draft followed by the normal review workflow. A status-prompt repair
utility can clean that prompt in one existing editable draft; it does not restore missing images or names
or modify a published revision. A revision in review or approved must first return to Draft through the
normal workflow before that repair can run.

## Import DokuWiki pages

**Imports → New → DokuWiki**. Give a wiki page's link (`https://wiki.infn.it/strutture/lnf/da/btf/dispositivi/stages`)
and, with **And every page under it**, its folder (namespace) and the folders below — for the calorimeter page,
also BGO, CALOBTF1 and CALOBTF2. No token: the wiki is read as anyone allowed to read it, and only the wikis this
installation allows (by default `wiki.infn.it`) can be imported.

Each wiki page becomes one **published** document (code `WIKI-…`), its text as Markdown with its tables and
lists, its pictures attached and shown in place, its wiki link kept (*Source link*). A link to another page of
the import leads to that page's document; a page under another (`calorimeter:bgo` under `calorimeter`) is its
*child*; an asset key named in a page links the document to the asset. **Running it again** finds each page's
document: a page that has not changed is skipped, one that has gets a new revision (the previous one is
superseded). At most 500 pages per run.

## Run an import on a schedule

In a configuration (new, or **Edit**), **Run again by itself**: every few hours, every day at a time, or every
week on a day at a time — a local time that stays put across the changes of daylight saving. The **Imports**
list shows each configuration's schedule, when it runs next, and how its last scheduled run went.

A scheduled run is the same as **Run**: an import of a wiki or a Confluence space checked every night adds a
revision only where a page changed.

- It runs **as the person who set the schedule**, with their permissions at the time; if they may no longer
  import there, the run fails and says so.
- It does not start while the configuration's previous run is still going (it tries again later).
- A failed run notifies that person, with the run's report. After **3 failures in a row** the schedule switches
  itself off, and the list says why.
- Set the schedule to **No** to stop it; **Run** still works.

## After an import

- **Review queue**: inferred facts, AI proposals and conflicts wait there for a decision.
- **Assets → Channels ↔ hardware**: proposed links between control channels and inventory units.
- **Assets → Map imported records**: records imported as they were in Insight are mapped onto the
  workspace's types, with a plan per source type that a person reviews before it is applied.

## Merge strategy

When an import meets a value a person changed since the previous run, the strategy decides: keep the
person's value (default), take the source's, or take whichever is newer.

## Check an import before running it again

1. Confirm the destination workspace and the saved configuration.
2. Read the previous run's counts and warnings.
3. Open a few representative records and their **Provenance**.
4. Look at the inferred facts, conflicts and proposed hardware links waiting in the **Review queue**.
5. Check the **merge strategy**, especially after people edited imported values.

Re-run the saved configuration to update the same source. Something that disappeared from the source has not
necessarily been removed or retired at the facility: find out before you change it by hand.


<!-- source-and-argus-auth-v1:begin -->
## Source credentials versus ARGUS authentication

A direct import reads a source system such as Jira or Confluence. Its saved configuration uses credentials
accepted by that source, in the authentication mode that source installation supports.

These credentials are distinct from an **ARGUS personal access token**, which lets an external script
call the ARGUS API. Do not use a Jira token at an ARGUS API-token prompt, or an ARGUS token in a Jira
source configuration.

For a manual Excel/CSV upload through **Assets → Import a spreadsheet**, use your existing browser
sign-in; no separate token is needed. The file may contain data you transcribed from Jira, but that does
not turn the upload into a direct Jira import or establish a saved Jira synchronisation configuration.

See **Importing a spreadsheet** for preparing and checking the file, and **My account, API tokens and
the mobile app** for ARGUS token scopes, workspace selection and authentication errors.
<!-- source-and-argus-auth-v1:end -->
## Import only selected Jira object types

In a Jira objects configuration, **Object types to import** accepts exact source type names separated by
commas or lines, for example `Camera` or `Camera, Chiller`. Use `#123` for an exact object type ID where a
name is ambiguous. A blank field preserves the full-schema import. A filtered run imports objects only
from the selected concrete types; it does not automatically include descendants or fetch referenced
objects in other types. It retains the schema's type definitions so the catalogue hierarchy and attribute
definitions remain available. Relations can resolve to existing visible objects; absent reference targets
are not invented. Unknown, ambiguous or abstract types stop the run before any source objects are written.
The selection is saved and used again for manual or scheduled runs. The frontend checks backend support
before saving a filtered configuration: both must be updated, or the filtered import is blocked.
