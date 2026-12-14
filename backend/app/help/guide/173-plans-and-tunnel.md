---
title: Floor plans by layer, and the tunnel
summary: A floor plan with what is on it, layer by layer — rooms and accesses, beamline, racks (one point each, opening their elevation), main fixed plant, other devices, cables and pipes, zones, open tickets and activities — and the tunnel along a beam path, with the hardware installed at each element and where it is.
keywords: [3D, three dimensions, beamline, beam pipe, magnet, linac, control room, workstation, desk, monitor, console, facing, rotation, relations, floor plan, plan, layers, layer, rack, room, zone, cable, pipe, ticket, activity, tunnel, beamline, s, longitudinal, beam path, where is]
order: 173
---

## A plan, layer by layer

Open a plan with **With layers** (on a place's page, under its plans, or from **On the floor plan**). The
drawing is the plan as it was uploaded; ARGUS draws the records over it and never writes on the drawing.

Turn layers on and off with the chips above the plan; your choice is remembered on this browser.

- On at first: **Rooms and accesses**, **Beamline**, **Racks**, **Main fixed plant** (klystrons, modulators,
  chillers, switchboards, UPS, air handling units…).
- Off at first: **Other devices**, **Cables and pipes**, **Zones** (radiation, fire, access), **Open tickets**
  and **Activities** (planned or under way, from yesterday to the next 30 days). Tickets and activities show as
  small counters next to the record they concern.

A **rack is one point**, a square, however many units it holds: what is mounted in it, or said to be in it, is
not drawn on its own. Click the square to open the rack's elevation. A ticket on a server in the rack is
counted on the rack.

Rooms, zones and cables come from their outlines and routes on the map, so they appear only on a plan that is
placed on the map. On a plan drawn by ARGUS a cable or pipe from another building starts at the wall it comes
through, named there, and a dot marks where it arrives. Rooms of another floor of the same building are left out.

From a record looked for — `?focus=` in the address, as the tunnel and Ask ARGUS use it — the plan opens around
it. A unit in a rack is shown as its rack, with a link that opens the rack with that unit selected.

## In 3D

**3D view** on the plan opens the same plan in three dimensions: the drawing on the floor, rooms as glass walls,
racks as cabinets with each unit at its height, front or rear, beamline, plant and devices. Drag to turn, scroll to
zoom, right-drag to move; **Reset view** comes back.

A **workstation** placed on the plan is drawn as its desk: the computer under it, a keyboard, and the monitors
attached to it on top, facing the person — four make a two-by-two wall. To show a control room as it is:

1. Record each monitor as an **IT Peripheral** of kind *Monitor*, with **Attached to** the workstation.
2. Place the workstation on the room's plan (its page → *Indoors* → *Place it inside*), click where its desk is,
   and set **Facing**: the way the person at the desk looks, in degrees clockwise from the top of the plan (0 up,
   90 right, 180 down, 270 left). A rack's Facing is the way its front door looks.

A click on a screen opens that monitor; on the desk or the computer, the workstation.

What is selected stands out: tinted orange, in a glowing box, under a pin that bobs above it. Opened from a record
(**In 3D** in the app, *See it in 3D* on the web), the view goes to it and selects it.

**Move it** (beside what is selected, for whoever may edit it) moves a record standing on this plan: click the floor
where it goes, turn it with **↺ 15°**, **↻ 15°** or **180°**, then **Save**. It stays in its room and on its floor;
its point and facing on the plan change, and its position on the map with them. Its height is its floor's: to put it
on another floor or in another room, use its page → *Indoors* → *Move it*. Something shown from a room's own plan
says so, and is moved on that plan; a unit moves in its rack.

The building's plan shows, where they are, what is placed on the plans of its rooms (a control room's desks, the
linac on the accelerator hall's plan), and a room's plan shows what was placed in it on the building's plan (its
racks) — when the plans are placed on the map. A room of the first floor stands on its floor, drawn as a
translucent slab at its height, with what is placed there on it.

The **beamline** is drawn the same way, very simplified: every magnet, cavity, gun, BPM, screen or dump placed on
the plan as the shape of its kind, as long as its record's *Magnetic/effective length*, at the beam's height, and
the beam pipe joining them in the order of their *s position*. Place each element at its point along the line
and set its **Facing** to the beam's direction (90 when the beam goes right on the plan); the point can be typed
in pixels in the placing form. On a plan placed on the map, the line is to scale.

**Relations** draws how the records are related as coloured arcs — what powers what, what feeds, cools, controls
or connects to what. By default only those of the record you click; untick *only those of the record selected* to
see them all, and choose the types. Where a record is (its room, its rack) is shown by placing it, not as a line.

## The tunnel

**Beam model → Tunnel with the hardware** (or **/tunnel**) draws a beam path to scale along `s`: each element
of the model, the rooms the path crosses as bands above it, and a dot under each element.

- grey: no hardware installed at that position;
- amber: hardware installed, but no room known for it;
- green: hardware installed and placed;
- red: the hardware has open tickets.

Click an element to see the hardware installed there: its serial, its room, its rack, its point on a floor
plan (a link opens the plan around it), what powers it and in which rack that supply is, and its open tickets.
Nothing is guessed: an element with nothing installed says so.

## Putting a record on the plan of the place it is in

A record said to be in a place — its **Located in**, or a `located in` relation — whose place has a floor plan
(its own, or the building's plan the room is drawn on) but which has no point on any plan yet, shows in **Indoors**:
*It is in … which has a floor plan, but it is on none of them yet*, with **Put it on the plan**. That opens the
placement already in that place and on that plan: click where it is and **Save** (top right). Right after a new
record is saved, the same is asked once. It is not offered to what is already shown on a plan another way: a unit
in a rack, or anything in a piece of equipment that has its point (a virtual machine on its host), is shown there;
a room or zone with an outline of its own, or one the plan itself draws, is drawn by it.

