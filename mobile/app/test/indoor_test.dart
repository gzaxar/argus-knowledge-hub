import 'dart:convert';

import 'dart:math' as math;

import 'package:argus_field/features/places/compass.dart';
import 'package:argus_field/features/places/plan3d_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'fake_server.dart';
import 'harness.dart';

http.Response _json(Object body) => http.Response(jsonEncode(body), 200, headers: {'content-type': 'application/json'});

// A 1×1 white PNG: the plan's picture in a test (its size is the plan's own, 1000 × 500).
final _png = base64Decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=');

const _plan = {'uid': 'p1', 'name': 'Ground floor plan', 'width_px': 1000, 'height_px': 500};

Map<String, Object?> _indoors({bool onPlan = true}) => {
      'uid': ionPumpUid,
      'placement': {
        'uid': 'ip1', 'place': {'uid': 'room-12', 'key': 'ROOM-12', 'name': 'Room 12', 'type': 'Area'},
        'level': {'uid': 'l0', 'name': 'Ground floor', 'ordinal': 0},
        'plan': onPlan ? _plan : null, 'x': onPlan ? 250 : null, 'y': onPlan ? 125 : null, 'state': 'confirmed'},
      'in': [
        {'uid': 'room-12', 'key': 'ROOM-12', 'name': 'Room 12', 'type': 'Area'},
        {'uid': 'hall-b1', 'key': 'HALL-B1', 'name': 'Hall B1', 'type': 'Area'},
        {'uid': 'bld-b', 'key': 'BLD-B', 'name': 'Building B', 'type': 'Building'},
      ],
      'contents': [], 'history': [],
    };

void _plans(Running app) {
  app.server.routes['GET /v1/plans/p1'] = _json({..._plan, 'mime_type': 'image/png', 'corners': [[1, 2]],
    'place': {'uid': 'bld-b', 'name': 'Building B'}, 'level': {'uid': 'l0', 'name': 'Ground floor', 'ordinal': 0},
    'placed': [{'uid': ionPumpUid, 'name': 'Ion pump gun area 2', 'x': 250, 'y': 125}]});
  app.server.routes['GET /v1/plans/p1/image'] = http.Response.bytes(_png, 200, headers: {'content-type': 'image/png'});
  app.server.routes['PUT /v1/assets/$ionPumpUid/indoors'] = _json({'uid': 'ip2', 'state': 'confirmed'});
}

void main() {
  testWidgets('an equipment page says which room it is in, shows it on the plan, and a tap moves it there',
      (tester) async {
    final app = await start(tester);
    app.server.routes['GET /v1/assets/$ionPumpUid/indoors'] = _json(_indoors());
    _plans(app);
    await app.go('/asset/$ionPumpUid');
    await tester.dragUntilVisible(find.byKey(const Key('asset-indoors')), find.byType(ListView).first, const Offset(0, -300));
    expect(find.text('In Room 12, Ground floor'), findsOneWidget);
    expect(find.text('which is in Hall B1 → Building B'), findsOneWidget);

    await app.tap('asset-show-plan');
    expect(find.text('Ground floor plan'), findsWidgets);
    expect(find.byKey(Key('plan-pin-$ionPumpUid')), findsOneWidget);
    expect(find.byKey(const Key('plan-target')), findsOneWidget, reason: 'its own pin, red and bigger');
    expect(find.text('Ion pump gun area 2'), findsWidgets, reason: 'named beside its pin');
    expect(find.textContaining('It is the red pin'), findsOneWidget);
    // The view opens on it, in the middle: a tap to the right and below of the middle is right and below of it.
    await tester.tapAt(tester.getCenter(find.byKey(const Key('plan-view'))) + const Offset(80, 40));
    await tester.pumpAndSettle();
    expect(find.text('Place it here?'), findsOneWidget);
    await app.tap('plan-place-confirm');
    final put = app.server.sent('PUT', '/v1/assets/$ionPumpUid/indoors').single;
    expect(put['plan_uid'], 'p1');
    expect(put['x'] as num, greaterThan(250), reason: 'in the plan\'s own pixels, right of where it was');
    expect(put['y'] as num, greaterThan(125));
    expect(put['place_uid'], 'room-12', reason: 'it stays in its room');
  });

  testWidgets('a record of a type with no map position still says where it is, and finds what else is there',
      (tester) async {
    final app = await start(tester);
    app.server.routes['GET /v1/assets/$ionPumpUid/location'] =
        _json({'uid': ionPumpUid, 'locatable': false, 'hidden': false, 'may_set': false, 'location': null,
          'history': [], 'observations': []});
    app.server.routes['GET /v1/assets/$ionPumpUid/indoors'] = _json(_indoors());
    _plans(app);
    await app.go('/asset/$ionPumpUid');
    await tester.dragUntilVisible(find.byKey(const Key('asset-same-place')), find.byType(ListView).first,
        const Offset(0, -300));
    expect(find.text('In Room 12, Ground floor'), findsOneWidget);
    expect(find.byKey(const Key('asset-show-plan')), findsOneWidget);
    expect(find.byKey(const Key('asset-show-3d')), findsOneWidget);
    expect(find.byKey(const Key('asset-location')), findsNothing, reason: 'no GPS position for this type');

    await app.tap('asset-same-place');
    expect(find.byKey(const Key('assets-list')), findsOneWidget);
    expect(find.text('In Room 12'), findsOneWidget);
    final asked = app.server.requests.lastWhere((r) => r.url.path == '/v1/assets' && r.url.queryParameters['limit'] != null);
    expect(asked.url.queryParameters['inside'], 'room-12');
  });

  testWidgets('the equipment list is narrowed to what is in a chosen place', (tester) async {
    final app = await start(tester);
    await app.tap('nav-assets');
    await app.tap('assets-where');
    await app.tap('place-choice-room-12');
    expect(find.text('In Room 12'), findsOneWidget);
    final asked = app.server.requests.lastWhere((r) => r.url.path == '/v1/assets' && r.url.queryParameters['limit'] != null);
    expect(asked.url.queryParameters['inside'], 'room-12');
    expect(find.byKey(Key('asset-$ionPumpUid')), findsOneWidget);
  });

  void scene(Running app) {
    // The scene: the rack on the plan, the server in it, and a desk placed on a room's own plan.
    app.server.routes['GET /v1/plans/p1/scene'] = _json({
      'items': [
        {'uid': 'rack-1', 'key': 'R1', 'name': 'Rack R1', 'type': 'Rack', 'x': 400, 'y': 200, 'layer': 'racks'},
        {'uid': 'desk-1', 'key': 'OPI', 'name': 'Console', 'type': 'Workstation', 'x': 700, 'y': 300,
          'layer': 'devices', 'on_plan': 'Control room plan'},
      ],
      'units': [{'uid': 'srv-1', 'name': 'Server 1', 'type': 'Server', 'rack_uid': 'rack-1'}],
    });
  }

  testWidgets('a unit in a rack is shown at its rack', (tester) async {
    final app = await start(tester);
    _plans(app);
    scene(app);
    app.server.routes['GET /v1/assets/srv-1/indoors'] = _json({'uid': 'srv-1', 'placement': null, 'in': [],
      'contents': [], 'history': []});
    await app.go('/plan/p1?asset=srv-1');
    expect(find.textContaining('Shown at its rack Rack R1'), findsOneWidget);
    expect(find.byKey(const Key('plan-pin-rack-1')), findsOneWidget);
    expect(find.byKey(const Key('plan-target')), findsOneWidget);
  });

  testWidgets("a pin says what it is, also one placed on a room's own plan", (tester) async {
    final app = await start(tester);
    _plans(app);
    scene(app);
    await app.go('/plan/p1');
    await tester.tap(find.byKey(const Key('plan-pin-desk-1')), warnIfMissed: false);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('plan-pin-about-desk-1')), findsOneWidget);
    expect(find.textContaining('placed on the plan Control room plan'), findsOneWidget);
  });

  testWidgets('the 3D opens in the app, on the record', (tester) async {
    final app = await start(tester, overrides: [
      embeddedPageProvider.overrideWithValue((context, ref, page) => Text('embedded $page')),
    ]);
    app.server.routes['GET /v1/assets/$ionPumpUid/indoors'] = _json(_indoors());
    _plans(app);
    await app.go('/plan/p1?asset=$ionPumpUid');
    await app.tap('plan-3d');
    final shown = tester.widget<Text>(find.textContaining('embedded ')).data!;
    expect(Uri.parse(shown.substring('embedded '.length)).path, '/embed/plans/p1/3d');
    expect(Uri.parse(shown.substring('embedded '.length)).queryParameters['focus'], ionPumpUid);
  });

  testWidgets('a unit in a room but not on a plan is offered the plans of its building', (tester) async {
    final app = await start(tester);
    app.server.routes['GET /v1/assets/$ionPumpUid/indoors'] = _json(_indoors(onPlan: false));
    for (final place in ['room-12', 'hall-b1']) {
      app.server.routes['GET /v1/assets/$place/levels'] = _json({'levels': [], 'plans': []});
    }
    app.server.routes['GET /v1/assets/bld-b/levels'] = _json({'levels': [], 'plans': [
      {..._plan, 'place': {'uid': 'bld-b', 'name': 'Building B'}, 'level': {'uid': 'l0', 'name': 'Ground floor'}},
    ]});
    _plans(app);
    await app.go('/asset/$ionPumpUid');
    await tester.dragUntilVisible(find.byKey(const Key('asset-pick-plan')), find.byType(ListView).first, const Offset(0, -300));
    await app.tap('asset-pick-plan');
    expect(find.text('Building B · Ground floor'), findsOneWidget);
    await app.tap('plan-choice-p1');
    expect(find.textContaining('Tap elsewhere to move it there'), findsOneWidget);
  });

  testWidgets('a plan placed on the map shows its north and the way the phone faces, and turns with it',
      (tester) async {
    final app = await start(tester, overrides: [
      headingSourceProvider.overrideWithValue(({double? lat, double? lon}) => Stream.value(const Heading(30, 5))),
    ]);
    _plans(app);
    // Drawn with east at its top: north is to the left on the picture (270° clockwise from the top).
    app.server.routes['GET /v1/plans/p1'] = _json({..._plan, 'mime_type': 'image/png', 'corners': [[1, 2]],
      'north_deg': 270, 'centre': {'latitude': 41.82, 'longitude': 12.67},
      'place': {'uid': 'bld-b', 'name': 'Building B'}, 'level': {'uid': 'l0', 'name': 'Ground floor', 'ordinal': 0},
      'placed': []});
    await app.go('/plan/p1');
    double angle(String key) {
      final m = tester.widget<Transform>(find.byKey(Key(key))).transform.storage;
      return ((math.atan2(m[1], m[0]) * 180 / math.pi) % 360 + 360) % 360;
    }
    expect(angle('plan-north'), closeTo(270, 0.01));
    expect(angle('plan-facing'), closeTo(300, 0.01), reason: 'facing 30° east of north: 270 + 30 on the picture');
    expect(find.text('Compass ±5°'), findsOneWidget);

    await app.tap('plan-turn');
    expect(angle('plan-turned'), closeTo(60, 0.01), reason: 'the plan turned back by 300°, so the way ahead is up');
    expect(angle('plan-facing'), closeTo(0, 0.01));
    expect(angle('plan-north'), closeTo(330, 0.01));
  });

  testWidgets('an unsure compass asks to be calibrated; a plan not on the map has no north', (tester) async {
    final app = await start(tester, overrides: [
      headingSourceProvider.overrideWithValue(({double? lat, double? lon}) => Stream.value(const Heading(10, 45))),
    ]);
    _plans(app);
    app.server.routes['GET /v1/plans/p1'] = _json({..._plan, 'mime_type': 'image/png', 'corners': [[1, 2]],
      'north_deg': 0, 'centre': {'latitude': 41.82, 'longitude': 12.67}, 'placed': []});
    await app.go('/plan/p1');
    expect(find.textContaining('wave the phone in a figure of eight'), findsOneWidget);

    app.server.routes['GET /v1/plans/p1'] = _json({..._plan, 'mime_type': 'image/png', 'corners': null, 'placed': []});
    await app.go('/asset/$ionPumpUid');
    await app.go('/plan/p1');
    expect(find.byKey(const Key('plan-north')), findsNothing);
    expect(find.textContaining('it has no north'), findsOneWidget);
  });
}
