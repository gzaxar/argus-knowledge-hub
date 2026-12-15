import 'dart:convert';

import 'package:argus_field/features/racks/rack_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'fake_server.dart';
import 'harness.dart';

http.Response _json(Object? body, [int status = 200]) =>
    http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json'});

Map<String, Object?> _mount(String uid, String kind, int? start, int height, String face,
        {String? asset, String? name, String type = 'Server', String? shelf, String? label}) =>
    {
      'uid': uid, 'kind': kind, 'start_u': start, 'height_u': height, 'face': face, 'shelf_uid': shelf,
      'label': label, 'note': null, 'source': 'manual', 'evidence': null, 'since': null,
      'top_u': start == null ? null : start + height - 1,
      'asset': asset == null ? null : {'uid': asset, 'key': asset.toUpperCase(), 'name': name ?? asset, 'type': type},
    };

final _rack = {
  'rack': {'uid': 'rack-1', 'key': 'R_ANX_01', 'name': 'R_ANX_01', 'units': 12, 'workspace_id': workspaceId},
  'mountings': [
    _mount('m1', 'device', 10, 2, 'front', asset: 'srv-1', name: 'IOC server'),
    _mount('m2', 'shelf', 6, 2, 'front', label: 'Shelf'),
    _mount('m3', 'device', null, 1, 'front', asset: 'mon-1', name: 'KVM', type: 'IT Peripheral', shelf: 'm2'),
    _mount('m4', 'reserved', 3, 1, 'both', label: 'Cooling'),
    _mount('m5', 'device', 1, 1, 'rear', asset: 'pdu-1', name: 'PDU rear', type: 'Power Supply'),
    _mount('m6', 'zero_u', null, 1, 'rear', asset: 'strip-1', name: 'Power strip', type: 'Power Supply'),
  ],
  'free': {'front': [], 'rear': []},
  'used_units': {'front': 5, 'rear': 2},
  'problems': [{'code': 'overlap', 'message': 'Two things in U3.'}],
  'plan': {'uid': 'p1', 'name': 'Ground floor plan'},
  'unplaced': [{'uid': 'sw-9', 'key': 'SW-9', 'name': 'Switch to mount', 'type': 'Switch'}],
  'not_located': [],
};

void main() {
  testWidgets('a rack from the top down: devices as tall as their units, a shelf and what is on it, free units',
      (tester) async {
    final app = await start(tester, prepare: (s) => s.routes['GET /v1/racks/rack-1'] = _json(_rack));
    await app.go('/rack/rack-1');
    expect(find.text('12U · 5U used at the front · 2U at the rear'), findsOneWidget);
    expect(find.text('Two things in U3.'), findsOneWidget);
    expect(find.text('IOC server'), findsOneWidget);
    expect(tester.getSize(find.byKey(const Key('rack-mount-m1'))).height, 60, reason: '2U tall');
    expect(find.text('On it: KVM'), findsOneWidget);
    expect(find.text('Cooling'), findsOneWidget, reason: 'reserved on both faces');
    expect(find.byKey(const Key('rack-free-12')), findsOneWidget);
    expect(find.text('U12'), findsOneWidget, reason: 'one or two free units: rows of their own');
    expect(find.text('PDU rear'), findsNothing, reason: 'the rear is the other face');

    await tester.tap(find.text('Rear'));
    await tester.pumpAndSettle();
    expect(find.text('PDU rear'), findsOneWidget);
    expect(find.text('IOC server'), findsNothing);
    expect(find.text('Cooling'), findsOneWidget);

    await tester.scrollUntilVisible(find.byKey(const Key('rack-unplaced-sw-9')), 200,
        scrollable: find.descendant(of: find.byKey(const Key('rack-body')), matching: find.byType(Scrollable)).first);
    expect(find.text('Power strip'), findsOneWidget, reason: 'its 0U strips');
    expect(find.text('Switch to mount'), findsOneWidget, reason: 'said to be in it, not placed yet');
  });

  testWidgets("a unit's page says which rack and units; it opens the rack on its face, the unit outlined",
      (tester) async {
    // The ion pump is the unit at U1 at the rear.
    final rack = jsonDecode(jsonEncode(_rack)) as Map<String, dynamic>;
    (rack['mountings'] as List)[4] = _mount('m5', 'device', 1, 1, 'rear', asset: ionPumpUid, name: 'PDU rear');
    final app = await start(tester, prepare: (s) {
      s.routes['GET /v1/racks/rack-1'] = _json(rack);
      s.routes['GET /v1/racks/of/$ionPumpUid'] = _json({'mounting_uid': 'm5', 'kind': 'device',
        'rack': {'uid': 'rack-1', 'key': 'R_ANX_01', 'name': 'R_ANX_01'}, 'start_u': 1, 'height_u': 1, 'face': 'rear'});
    });
    await app.go('/asset/$ionPumpUid');
    await tester.scrollUntilVisible(find.byKey(const Key('asset-in-rack')), 300,
        scrollable: find.descendant(of: find.byKey(const Key('asset-body-list')), matching: find.byType(Scrollable)).first);
    expect(find.text('In rack R_ANX_01'), findsOneWidget);
    expect(find.text('U1 · rear'), findsOneWidget);
    expect(find.text('No location yet'), findsNothing, reason: 'it is where its rack is');
    expect(find.byKey(const Key('asset-pick-plan')), findsNothing);
    await app.tap('asset-in-rack');
    expect(find.text('PDU rear'), findsOneWidget, reason: 'opened on the rear, where the unit is');
    final selected = tester.widget<SegmentedButton<String>>(find.byKey(const Key('rack-face'))).selected;
    expect(selected, {'rear'});
  });

  testWidgets('a unit in no rack says nothing about racks; a rack offers its elevation', (tester) async {
    final app = await start(tester, prepare: (s) => s.routes['GET /v1/racks/of/$ionPumpUid'] = _json(null));
    await app.go('/asset/$ionPumpUid');
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('asset-in-rack'), skipOffstage: false), findsNothing);
    expect(find.byKey(const Key('asset-open-rack'), skipOffstage: false), findsNothing);
  });

  testWidgets('a long run of free units is one row that says how many', (tester) async {
    final empty = {..._rack, 'mountings': [_mount('m1', 'device', 1, 1, 'front', asset: 'srv-1', name: 'Low server')]};
    final app = await start(tester, prepare: (s) => s.routes['GET /v1/racks/rack-1'] = _json(empty));
    await app.go('/rack/rack-1');
    expect(find.text('U2–U12 · 11U free'), findsOneWidget);
    expect(find.byKey(const Key('rack-free-11')), findsNothing);
    expect(find.text('Low server'), findsOneWidget);
  });

  test('units are said as people say them', () {
    expect(unitsText(12, 1), 'U12');
    expect(unitsText(12, 3), 'U12–U14');
    expect(unitsText(null, 2), '');
  });
}
