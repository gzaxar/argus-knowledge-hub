# Rack survey from the phone

A guided survey of a rack, with the ARGUS Field app (**Assets → ⋮ → Survey a rack**) or on the web (**Assets →
Tools → Survey a rack from photos**, `/racks/census`): photograph the rack and its units, take or correct what is
read, review the whole rack, save. Backend `app/services/rack_census.py`, API `/v1/rack-census`, app
`mobile/app/lib/features/census/`, web `webapp/src/pages/racks/Census.tsx`.

## The steps

1. **The rack.** Photograph its front and, if useful, its rear. Either start from a rack already in ARGUS (found
   by name or key), or from a rack not recorded yet: what is read on its label (name, identifier) is proposed, and
   racks it may be — the same key or name, or the racks of the room said — are offered ("It is this one"). For a
   new rack the person says its name, height in units and room, and may choose its point on the room's floor plan;
   the point is used only once confirmed ("Is it here? — Yes, here"). Nothing is guessed about where it stands.
   **The units seen on the photo of the whole rack.** The photo of the front (or rear) is also read for the units
   mounted in it, top down: what each is (a type of the workspace, when it is one), its maker, model and the name on
   its own label when they can be read, its height and the empty units above it, and its lowest unit only when the
   numbers on the rails are readable — with the confidence and what was seen (`ai.rack.units/1`, an intake run
   `rack.units`). The person chooses which to take and says the top unit of the first one: the others are counted
   down from it with the heights and gaps seen ("counted down from U40", at most 70% sure). Taken, each becomes a
   unit of the survey with those proposals; with **Use what was read** they are its values at once (a unit with a
   possible duplicate is still left to decide), and a name not written on a unit is made from what it is and its
   place from the top, and says it was not read. **Record the rack itself too** makes a rack not in ARGUS a new
   record with them, named and sized from what was read on it where the person has not said. Every unit is still
   checked in the review, and its label can be photographed to read its serial number. The photo is kept as the
   evidence of each unit taken from it.
   **What the person says about the photo** (`hint`, at most 1000 characters: "a rack with 11 network switches")
   goes to the model with it, for the units and for the rack's own reading — a guide to what to look for, never a
   reason to list a unit not seen; a different count is said in the rack's evidence. It is kept with what was seen
   (`seen.hint`) and shown beside it. **New asset** hands a rack photo and its description to a new survey (when
   the description speaks of a rack, or the photo is read as one): the survey reads it as the rack's front at once.
   Naming the product helps most: "11 Libera Brilliance Single Pass" makes ten switches-by-their-ports into ten
   Instrumentation Technologies Libera Brilliance Single Pass, each matched to the product model of the shared
   catalogue (a global product model is found from every workspace; among several, the one named exactly as read).
   A "label" that only repeats the product printed on every panel is dropped, so the units are not all named alike.
   When the hint names units of different kinds ("and one switch"), each kind goes to the units whose front looks
   like it, never to a place chosen to make the count match; saying where ("a switch at the bottom") is surest.
   **A rack ARGUS already fills.** The survey starts from what is mounted in it (`rack.mounted`, top down): listed
   under "Its units" as *Already in ARGUS* and drawn in grey on the small rack — not "No unit yet". The model is told
   those units (name, type, height, place, face) as a guide to their heights and order. Each unit seen is matched to
   a recorded one (`seen.units[].in_argus`): the one at its place when its place is known, else, when the photo shows
   as many units as are recorded on that face, the one in the same order. Taken, a matched unit is that record
   (`link`), keeping its name, height and place from ARGUS, with what the photo says beside them as proposals; it is
   never made again. Saving leaves a unit checked where it already is untouched ("stays at U1–U2 front"): no new
   mounting row, only its photos; a unit not checked in the survey stays as it is.
2. **Each unit.** Photograph it; photograph its label or nameplate apart when the front does not show it. What the
   vision model reads — type, name, manufacturer, model, the serial number of that very unit, its height and its
   lowest unit when they are written on it — comes back as **proposals**, each with where it was read (the quoted
   text), how sure (a percentage), and whether it was really seen. A label's reading wins for the identity fields.
   The product model catalogue proposes the height ("catalogue: Halberd R7 server is 2 U"). Nothing is used until
   the person taps **Use**, or types the value; a value that was not read is shown as *not read — type it*.
   Without a vision model nothing is proposed and everything is typed.
3. **Which record.** A unit is linked to a record already in ARGUS, made as a new one, or left out. Possible
   duplicates are shown first: the same serial number (strong), the same key read on it, the same name, a unit of the
   same model already in the rack (weak). Making a new record while a strong or medium one is listed needs the person
   to say *I checked: it is another unit*. Its position is chosen on the drawing of the rack (a tap on a unit number)
   or typed, front or rear.
4. **Review and save.** The review lists what is missing (a decision, a type or name for a new record, a lowest unit
   or height not read), what overlaps or sticks out of the rack (the rack service's own checks, with the units
   already mounted), and possible duplicates. **Save the rack** is offered only when nothing is listed. Saving
   makes the rack (and places it, with its confirmed point) and the new records through the same code as the forms,
   mounts every unit through the rack service — with `source = "census"` and, as evidence, the survey, the photos
   and where each value came from (`{"serial": {"source": "label", "confidence": 0.99}}`) — and keeps each photo on
   the record it shows.

A survey is kept on the server at every step (`rack_censuses`): **Left half-way** lists the open ones, to resume
on this phone or another. Leaving one (*abandoned*) changes nothing. Applying is refused whole while the review
finds anything.

## API

| | |
|---|---|
| `POST /v1/rack-census` `{rack_uid?, place_uid?}` | start |
| `GET /v1/rack-census` | the open surveys |
| `GET`, `DELETE /v1/rack-census/{uid}` | read; leave it |
| `POST /{uid}/photos` multipart `role` (rack_front, rack_rear, device, label), `item`, `file`, `hint` | a photo and its reading, guided by what the person said |
| `POST /{uid}/seen` `{units?, top_u?, use, rack}` | the units seen on the photo of the whole rack, into the survey |
| `PUT /{uid}/rack` `{existing}` or `{values: {name, key, units, place_uid, plan_uid, x, y, position_confirmed}}` | which rack |
| `PUT /{uid}/items/{item}` `{values, decision, asset_uid, duplicate_checked}` | a unit's values and record |
| `GET /{uid}/review`, `POST /{uid}/apply` | review; make it so (409 with what is missing) |

A value sent as `{"value": …, "source": "photo"|"label"|"catalogue", "confidence": …}` was taken from a proposal; a
plain value was typed (`source = "person"`).

## Export and import

Surveys themselves are not carried by a workspace bundle (work in progress on a phone); what a survey applied is:
the rack, the records, their mountings with their evidence, and the photos as attachments of the records.
