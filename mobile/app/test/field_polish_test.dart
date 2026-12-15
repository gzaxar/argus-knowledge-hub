import 'dart:convert';

import 'package:argus_field/widgets/common.dart';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'fake_server.dart';
import 'harness.dart';

http.Response _json(Object body, [int status = 200]) =>
    http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json'});

Uri _lastAssets(Running app) =>
    app.server.requests.lastWhere((r) => r.url.path == '/v1/assets' && r.url.queryParameters['limit'] != null).url;

void main() {
  testWidgets("Explore's map opens on the workspace's records, not the build's default place", (tester) async {
    final app = await start(tester, prepare: (s) {
      s.routes['GET /v1/map/extent'] = _json({'bbox': [26.04, 44.34, 26.06, 44.36]}); // ELI-NP, Măgurele
      s.routes['GET /v1/map/features'] = _json({'type': 'FeatureCollection', 'features': []});
    });
    await app.tap('nav-explore');
    await app.tap('explore-map');
    final centre = tester.widget<FlutterMap>(find.byKey(const Key('map'))).mapController!.camera.center;
    expect(centre.latitude, closeTo(44.35, 0.01));
    expect(centre.longitude, closeTo(26.05, 0.01));
  });

  testWidgets("the equipment list is the workspace's own until the shared catalogue or a type is asked for",
      (tester) async {
    final app = await start(tester);
    await app.go('/assets');
    expect(_lastAssets(app).queryParameters['own'], 'true');
    await app.tap('assets-shared');
    expect(_lastAssets(app).queryParameters.containsKey('own'), isFalse);
    await app.tap('assets-shared');
    await app.tap('type-filter');
    await app.tap('type-slice-20463f:argus-object:vacuum-gauge');
    expect(_lastAssets(app).queryParameters.containsKey('own'), isFalse, reason: 'a type shows all of that type');
    expect(find.byKey(const Key('assets-shared')), findsNothing);
  });

  testWidgets('the search clears in a tap', (tester) async {
    final app = await start(tester);
    await app.go('/assets');
    expect(find.byKey(const Key('assets-search-clear')), findsNothing);
    await app.type('assets-search', 'arc');
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pumpAndSettle();
    expect(_lastAssets(app).queryParameters['q'], 'arc');
    await app.tap('assets-search-clear');
    final field = tester.widget<EditableText>(
        find.descendant(of: find.byKey(const Key('assets-search')), matching: find.byType(EditableText)));
    expect(field.controller.text, isEmpty);
    expect(_lastAssets(app).queryParameters.containsKey('q'), isFalse);
  });

  testWidgets('a typed label no record carries: what is named like it, before "not found"', (tester) async {
    // The resolver knows one other code: "ion pump" is no key or label (404).
    final app = await start(tester, prepare: (s) => s.labelLookups['SOME-OTHER-CODE'] = {'kind': 'asset'});
    await app.go('/lookup/${Uri.encodeComponent('ion pump')}');
    expect(find.byKey(const Key('resolve-named-like')), findsOneWidget);
    expect(find.textContaining('Named like it'), findsOneWidget);
    expect(find.byKey(const Key('resolve-register')), findsOneWidget, reason: 'registering stays possible');
  });

  testWidgets('placed in a room without a point on the map: "No map position", not "No location yet"',
      (tester) async {
    final app = await start(tester, prepare: (s) {
      s.noLocationFor.add(ionPumpUid);
      s.routes['GET /v1/assets/$ionPumpUid/indoors'] = _json({
        'uid': ionPumpUid,
        'placement': {'uid': 'ip1', 'place': {'uid': 'room-12', 'key': 'ROOM-12', 'name': 'Room 12', 'type': 'Area'},
          'level': null, 'plan': null, 'x': null, 'y': null, 'state': 'confirmed'},
        'in': [{'uid': 'room-12', 'key': 'ROOM-12', 'name': 'Room 12', 'type': 'Area'}],
        'contents': [], 'history': [],
      });
    });
    await app.go('/asset/$ionPumpUid');
    await tester.scrollUntilVisible(find.byKey(const Key('asset-location')), 300,
        scrollable: find.descendant(of: find.byKey(const Key('asset-body-list')), matching: find.byType(Scrollable)).first);
    expect(find.text('No map position'), findsOneWidget);
    expect(find.text('No location yet'), findsNothing);
    expect(find.text('In Room 12'), findsOneWidget);
  });

  test('a type is shown by an icon of what it is', () {
    expect(typeIcon('Rack'), Icons.dns_outlined);
    expect(typeIcon('Switch'), Icons.lan_outlined);
    expect(typeIcon('Workstation'), Icons.computer_outlined);
    expect(typeIcon('IT Peripheral monitor'), Icons.monitor_outlined);
    expect(typeIcon('Area'), Icons.meeting_room_outlined);
    expect(typeIcon('Thing'), Icons.memory);
  });
}
