import 'dart:convert';

import 'package:argus_field/app/app.dart';
import 'package:argus_field/app/providers.dart';
import 'package:argus_field/domain/models.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'harness.dart';

void main() {
  testWidgets('Home loads Today before Work and keeps the first result when navigating', (tester) async {
    final app = await start(tester, prepare: (server) {
      server.routes['GET /v1/activities'] = http.Response(jsonEncode({
        'items': [
          {'id': 'boot-activity', 'title': 'Inspect the linac today', 'status': 'planned',
            'visibility': 'workspace', 'all_day': false, 'may_change': true},
        ],
        'counts': {'planned': 1, 'in_progress': 0, 'completed': 0, 'overdue': 0, 'total': 1},
        'total': 1,
        'next_offset': null,
      }), 200, headers: {'content-type': 'application/json'});
    });
    expect(find.byKey(const Key('home-today')), findsOneWidget);
    expect(find.text('Inspect the linac today'), findsOneWidget,
        reason: 'the first Home request sees the fixture, before any navigation');
    final first = app.server.requests.firstWhere((r) => r.method == 'GET' && r.url.path == '/v1/activities');
    expect(first.url.queryParameters, containsPair('view', 'today'));
    expect(first.url.queryParameters, containsPair('mine', 'true'));
    expect(first.url.queryParameters, containsPair('tz', 'UTC'),
        reason: 'the shared harness supplies a deterministic timezone without a native plugin');

    await app.tap('home-activities');
    final activitiesTab = find.byWidgetPredicate(
      (widget) => widget is ChoiceChip && widget.key == const Key('work-activities'),
    );
    expect(activitiesTab, findsOneWidget);
    expect(tester.widget<ChoiceChip>(activitiesTab).selected, isTrue);
    expect(find.text('Inspect the linac today'), findsOneWidget);
    await app.tap('nav-home');
    expect(find.text('Inspect the linac today'), findsOneWidget);
    await app.tap('nav-work');
    expect(find.text('Inspect the linac today'), findsOneWidget);
    expect(app.server.requests.where((r) => r.method == 'GET' && r.url.path == '/v1/activities' &&
        r.url.queryParameters['view'] == 'today'), hasLength(1),
        reason: 'Home and Work share the retained Today result');
  });

  testWidgets('legacy list links keep their filters and select the corresponding destination', (tester) async {
    final app = await start(tester);
    await app.go('/documents?status=in_review');
    expect(tester.widget<NavigationBar>(find.byKey(const Key('nav-bar'))).selectedIndex, 3);
    expect(tester.widget<ChoiceChip>(find.byKey(const Key('documents-status-in_review'))).selected, isTrue);
    expect(find.text('Ion pump bake-out'), findsOneWidget);
    expect(find.text('Ion pump replacement'), findsNothing);
    await app.go('/documents?status=overdue');
    expect(tester.widget<ChoiceChip>(find.byKey(const Key('documents-status-overdue'))).selected, isTrue);
    expect(find.text('Ion pump replacement'), findsOneWidget);
    expect(find.text('Ion pump bake-out'), findsNothing);

    await app.go('/assets?inside=room-12&in=Room%2012');
    expect(tester.widget<NavigationBar>(find.byKey(const Key('nav-bar'))).selectedIndex, 1);
    expect(find.text('In Room 12'), findsOneWidget);
    final request = app.server.requests.lastWhere((r) => r.url.path == '/v1/assets' && r.url.queryParameters['limit'] != null);
    expect(request.url.queryParameters['inside'], 'room-12');

    await app.go('/tickets');
    expect(tester.widget<NavigationBar>(find.byKey(const Key('nav-bar'))).selectedIndex, 2);
    expect(find.byKey(const Key('tickets-list')), findsOneWidget);
    await app.go('/graph');
    expect(tester.widget<NavigationBar>(find.byKey(const Key('nav-bar'))).selectedIndex, 3);
    expect(find.byKey(const Key('graph-search')), findsOneWidget);
  });

  testWidgets('Knowledge keeps a document search while visiting the graph and another destination', (tester) async {
    final app = await start(tester);
    await app.tap('nav-knowledge');
    await app.type('documents-search', 'flange');
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pumpAndSettle();
    await app.tap('knowledge-graph');
    expect(find.byKey(const Key('graph-search')), findsOneWidget);
    await app.tap('nav-home');
    await app.tap('nav-knowledge');
    expect(find.byKey(const Key('graph-search')), findsOneWidget);
    await app.tap('knowledge-documents');
    expect(find.widgetWithText(TextField, 'flange'), findsOneWidget);
    expect(find.text('Ion pump replacement'), findsOneWidget);
    expect(find.text('Ion pump bake-out'), findsNothing);
  });

  testWidgets('Explore offers only supported modes and keeps scanning reachable', (tester) async {
    final app = await start(tester, overrides: [
      workspaceFeaturesProvider.overrideWith((_) async => <String>{}),
    ]);
    await app.tap('nav-explore');
    expect(find.byKey(const Key('assets-list')), findsOneWidget);
    expect(find.byKey(const Key('explore-map')), findsNothing);
    expect(find.byKey(const Key('explore-nearby')), findsNothing);
    expect(find.byKey(const Key('shell-scan')), findsOneWidget);
  });

  testWidgets('changing workspace clears retained Explore filters before reading the new workspace', (tester) async {
    final app = await start(tester);
    await app.tap('nav-explore');
    await app.type('assets-search', 'arc');
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pumpAndSettle();
    expect(find.widgetWithText(TextField, 'arc'), findsOneWidget);

    final container = ProviderScope.containerOf(tester.element(find.byType(ArgusFieldApp)));
    await container.read(sessionProvider.notifier).chooseWorkspace(
      const WorkspaceChoice(id: 'another', name: 'Another facility', canCreate: true, canReadTickets: true),
    );
    await tester.pumpAndSettle();
    final searchInput = tester.widget<EditableText>(find.descendant(
      of: find.byKey(const Key('assets-search')), matching: find.byType(EditableText),
    ));
    expect(searchInput.controller.text, isEmpty);
    final request = app.server.requests.lastWhere((r) => r.url.path == '/v1/assets' && r.url.queryParameters['limit'] != null);
    expect(request.headers['X-Workspace-Id'], 'another');
    expect(request.url.queryParameters['q'], anyOf(isNull, isEmpty));
  });

  testWidgets('a wider layout changes navigation without losing the open list', (tester) async {
    final app = await start(tester);
    await app.tap('nav-explore');
    await app.type('assets-search', 'arc');
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pumpAndSettle();
    // A tablet, or a phone turned on its side: 1100 × 900 logical pixels.
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(1100, 900);
    addTearDown(tester.view.reset);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('nav-rail')), findsOneWidget);
    expect(find.byKey(const Key('nav-bar')), findsNothing);
    expect(find.widgetWithText(TextField, 'arc'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('capture options are reachable without acquiring media or creating records', (tester) async {
    final app = await start(tester);
    await app.tap('home-acquire');
    expect(find.byKey(const Key('capture-hub')), findsOneWidget);
    for (final key in ['acquire-scan', 'acquire-register', 'acquire-survey', 'acquire-voice', 'acquire-document']) {
      expect(find.byKey(Key(key)), findsOneWidget);
    }
    expect(app.photos.taken, 0);
    expect(app.server.sent('POST', '/v1/assets'), isEmpty);
    expect(app.server.sent('POST', '/v1/documents'), isEmpty);
    expect(app.server.sent('POST', '/v1/activities'), isEmpty);
    await app.tap('acquire-survey');
    expect(find.text('Rack survey'), findsWidgets);
    expect(app.photos.taken, 0);
  });
}
