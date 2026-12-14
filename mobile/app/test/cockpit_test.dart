import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'fake_server.dart';
import 'harness.dart';

void main() {
  testWidgets("home keeps to the person's work: their tickets, today, quick actions — not the workspace's counts",
      (tester) async {
    final r = await start(tester, prepare: (s) => s.serveOverview = true);
    expect(find.text('YOUR TICKETS'), findsOneWidget);
    expect(find.byKey(const Key('home-today')), findsOneWidget);
    for (final k in ['home-capture', 'home-acquire', 'home-activities', 'home-overview']) {
      expect(find.byKey(Key(k)), findsOneWidget, reason: k);
    }
    expect(find.text('Open tickets'), findsNothing, reason: 'the counts are on the workspace overview');
    expect(find.text('KNOWLEDGE HEALTH'), findsNothing);
    expect(find.text('RECENT ACTIVITY'), findsNothing);
    r.toString();
  });

  testWidgets('the workspace overview: the counts, hotspots, knowledge health, states and activity', (tester) async {
    final r = await start(tester, prepare: (s) => s.serveOverview = true);
    await r.tap('home-overview');
    expect(find.text('Workspace overview'), findsOneWidget);
    expect(find.text('Open tickets'), findsOneWidget);
    expect(find.text('2 in total'), findsOneWidget);
    expect(find.text('Awaiting approval'), findsOneWidget);
    expect(find.byKey(const Key('cockpit-asset-$ionPumpUid')), findsWidgets);
    expect(find.text('KNOWLEDGE HEALTH'), findsOneWidget);
    expect(find.textContaining('waiting for approval'), findsOneWidget);
    expect(find.byKey(const Key('cockpit-by-state')), findsOneWidget);
    expect(find.text('RECENT ACTIVITY'), findsOneWidget);

    await r.tap('cockpit-open-tickets');
    expect(find.byKey(const Key('tickets-list')), findsOneWidget);
  });

  testWidgets('the overview is in the menu too', (tester) async {
    final r = await start(tester, prepare: (s) => s.serveOverview = true);
    await r.tap('nav-menu');
    await r.tap('drawer-overview');
    expect(find.text('Workspace overview'), findsOneWidget);
  });

  testWidgets("the overview's Awaiting approval opens the documents in review, not all of them", (tester) async {
    final r = await start(tester, prepare: (s) => s.serveOverview = true);
    await r.go('/overview');
    await tester.tap(find.text('Awaiting approval'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('documents-list')), findsOneWidget);
    expect(find.text('Ion pump bake-out'), findsOneWidget);
    expect(find.text('Ion pump replacement'), findsNothing);
    expect(tester.widget<ChoiceChip>(find.byKey(const Key('documents-status-in_review'))).selected, isTrue);
  });
}
