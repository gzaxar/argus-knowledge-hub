import 'dart:convert';

import 'package:argus_field/app/app.dart';
import 'package:argus_field/app/providers.dart';
import 'package:argus_field/core/session.dart';
import 'package:argus_field/domain/models.dart';
import 'package:argus_field/app/router.dart';
import 'package:argus_field/features/shell/section_header.dart' show LinkTap;
import 'package:argus_field/features/ask/voice.dart';
import 'package:argus_field/features/auth/auth_service.dart';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:latlong2/latlong.dart';

import 'fake_server.dart';
import 'harness.dart';

http.Response _json(Object body, [int status = 200]) =>
    http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json'});

http.Response _events(List<Map<String, Object?>> events) => http.Response.bytes(
    utf8.encode(events.map((e) => 'data: ${jsonEncode(e)}\n\n').join()), 200,
    headers: {'content-type': 'text/event-stream'});

final _answer = _events([
  {'type': 'conversation', 'id': 'conv-1', 'title': 'Pump'},
  {'type': 'text', 'text': 'It was serviced in May.'},
  {'type': 'done', 'answer': 'It was serviced in May.', 'steps': [], 'stopped': 'answered', 'error': null, 'seconds': 1},
]);

/// A voice that counts what is asked of it.
class _Voice implements Voice {
  int listens = 0, stops = 0, quiets = 0;

  @override
  bool get canListenWhileSpeaking => false;
  @override
  Future<bool> canListen() async => true;
  @override
  Future<void> listen(void Function(String words, bool last) onWords,
      {void Function(double level)? onLevel, void Function(VoiceError error)? onError}) async => listens++;
  @override
  Future<void> stopListening() async => stops++;
  @override
  Future<void> speak(String text, {void Function()? onWord}) async {}
  @override
  Future<void> quiet() async => quiets++;
  @override
  Future<void> setRate(double rate) async {}
}

/// A sign-in service that renews every time it is asked, with another token (and the same person, workspace).
class _RenewingAuth implements Authenticator {
  int renewed = 0;
  @override
  bool get supportsOidc => false;
  @override
  Future<Session> signInWithOidc([String provider = 'main']) => throw UnimplementedError();
  @override
  Future<Session?> refresh(Session s) async => s.copyWith(accessToken: 'renewed-${++renewed}');
  @override
  Future<void> endSession(Session s) async {}
}

void _size(WidgetTester tester, Size size) {
  tester.view.devicePixelRatio = 1;
  tester.view.physicalSize = size;
  addTearDown(tester.view.reset);
}

ProviderContainer _container(WidgetTester tester) => ProviderScope.containerOf(tester.element(find.byType(ArgusFieldApp)));

Future<void> _search(Running app, String key, String text) async {
  await app.type(key, text);
  await app.tester.pump(const Duration(milliseconds: 450));
  await app.tester.pumpAndSettle();
}

/// What the search field really holds (its controller), not what a finder happens to match.
String _typed(WidgetTester tester, String key, {bool skipOffstage = true}) => tester.widget<EditableText>(find.descendant(
    of: find.byKey(Key(key), skipOffstage: skipOffstage),
    matching: find.byType(EditableText, skipOffstage: skipOffstage))).controller.text;

void main() {
  group('navigation', () {
    testWidgets('a rail at the side from 840 × 480 and on a phone turned on its side, the bar otherwise', (tester) async {
      _size(tester, const Size(839, 900));
      final app = await start(tester);
      expect(find.byKey(const Key('nav-bar')), findsOneWidget);
      expect(find.byKey(const Key('nav-rail')), findsNothing);

      tester.view.physicalSize = const Size(840, 480);
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('nav-rail')), findsOneWidget);
      expect(find.byKey(const Key('nav-bar')), findsNothing);
      final rail = tester.widget<NavigationRail>(find.byKey(const Key('nav-rail')));
      expect(rail.destinations.map((d) => (d.label as Text).data), ['Home', 'Explore', 'Work', 'Knowledge', 'Ask']);
      await app.tap('nav-work');
      expect(tester.widget<NavigationRail>(find.byKey(const Key('nav-rail'))).selectedIndex, 2);

      // A phone on its side: low and wide — a rail too, so the bar does not take the height the list needs, and
      // the modes in the toolbar's title rather than a row of their own.
      tester.view.physicalSize = const Size(914, 411);
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('nav-rail')), findsOneWidget);
      expect(tester.widget<NavigationRail>(find.byKey(const Key('nav-rail'))).selectedIndex, 2);
      final chips = find.byKey(const Key('work-activities'));
      expect(find.ancestor(of: chips, matching: find.byType(NavigationToolbar)), findsOneWidget,
          reason: 'the modes are in the toolbar row');
      expect(tester.takeException(), isNull);

      // Low but narrow (a small phone, a split screen): the bar.
      tester.view.physicalSize = const Size(420, 470);
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('nav-bar')), findsOneWidget);
    });

    testWidgets('enlarged text: every destination lays out, its labels whole', (tester) async {
      tester.platformDispatcher.textScaleFactorTestValue = 2;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      _size(tester, const Size(412, 915));
      final app = await start(tester);
      for (final d in ['nav-explore', 'nav-work', 'nav-knowledge', 'nav-ask', 'nav-home']) {
        await app.tap(d);
        expect(tester.takeException(), isNull, reason: d);
      }
      expect(find.text('Explore'), findsWidgets);
      await tester.scrollUntilVisible(find.byKey(const Key('home-acquire')), 200,
          scrollable: find.descendant(of: find.byKey(const Key('home-personal')), matching: find.byType(Scrollable)).first);
      expect(tester.takeException(), isNull);
    });

    testWidgets('a hidden mode or destination runs no tickers and takes no focus; a mode opens only when chosen',
        (tester) async {
      final app = await start(tester);
      await app.tap('nav-explore');
      expect(find.byKey(const Key('map'), skipOffstage: false), findsNothing, reason: 'the map is not opened yet');
      expect(app.server.requests.where((r) => r.url.path.startsWith('/v1/map/')), isEmpty);
      await app.tap('explore-map');
      expect(find.byKey(const Key('map')), findsOneWidget);
      await app.tap('explore-assets');

      final map = tester.element(find.byKey(const Key('map'), skipOffstage: false));
      expect(TickerMode.valuesOf(map).enabled, isFalse, reason: 'the map kept, but still');
      expect(tester.widget<HeroMode>(find.ancestor(of: find.byKey(const Key('map'), skipOffstage: false),
          matching: find.byType(HeroMode, skipOffstage: false)).first).enabled, isFalse);
      final search = find.descendant(of: find.byKey(const Key('assets-search')), matching: find.byType(EditableText));
      expect(TickerMode.valuesOf(tester.element(search)).enabled, isTrue);

      final home = find.descendant(of: find.byKey(const Key('home-search'), skipOffstage: false),
          matching: find.byType(EditableText, skipOffstage: false));
      expect(TickerMode.valuesOf(tester.element(home)).enabled, isFalse, reason: 'Home is kept behind Explore');
      expect(tester.widget<EditableText>(home).focusNode.canRequestFocus, isFalse,
          reason: 'nothing hidden takes the focus');
      expect(tester.widget<EditableText>(search).focusNode.canRequestFocus, isTrue);
    });

    testWidgets("a link to a mode chooses it, and keeps the destination's other modes as they were", (tester) async {
      final app = await start(tester);
      await app.go('/graph');
      await _search(app, 'graph-search', 'pump');
      await app.go('/documents?status=in_review');
      expect(find.byKey(const Key('documents-list')), findsOneWidget);
      await app.tap('knowledge-graph');
      expect(_typed(tester, 'graph-search'), 'pump', reason: 'the graph kept its search');
      // The same link tapped again in the app (a cockpit count): Documents again, though the address is the same.
      _container(tester).read(routerProvider).go('/documents?status=in_review', extra: LinkTap());
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('documents-list')), findsOneWidget, reason: 'the same link again chooses Documents');
      expect(tester.widget<ChoiceChip>(find.byKey(const Key('documents-status-in_review'))).selected, isTrue);
    });
  });

  group('retained state', () {
    testWidgets('a token renewal keeps what the destinations hold; requests go with the new token', (tester) async {
      final auth = _RenewingAuth();
      final app = await start(tester, stored: {
        // Expired at once: every request renews it, with another token.
        'argus.session': '{"accessToken":"tok","authType":"oidc","refreshToken":"r","expiresAt":"2020-01-01T00:00:00Z",'
            '"workspaceId":"$workspaceId","workspaceName":"Slice","deviceId":"dev-1"}',
      }, overrides: [authenticatorProvider.overrideWithValue(auth)]);
      await app.tap('nav-explore');
      await _search(app, 'assets-search', 'arc');
      final before = auth.renewed;
      await app.tap('nav-work');
      await app.tap('nav-explore');
      await tester.drag(find.byKey(const Key('assets-list')), const Offset(0, 300)); // pull to refresh: a request
      await tester.pumpAndSettle();
      expect(auth.renewed, greaterThan(before), reason: 'renewed while the search was kept');
      expect(_typed(tester, 'assets-search'), 'arc');
      final last = app.server.requests.lastWhere((r) => r.url.path == '/v1/assets' && r.url.queryParameters['limit'] != null);
      expect(last.headers['Authorization'], 'Bearer renewed-${auth.renewed}');
      expect(last.url.queryParameters['q'], 'arc');
    });

    testWidgets("another workspace starts Knowledge and Work afresh, the same one keeps them", (tester) async {
      final app = await start(tester);
      await app.tap('nav-knowledge');
      await _search(app, 'documents-search', 'flange');
      await app.tap('nav-work');
      await app.tap('work-tickets');
      await _container(tester).read(sessionProvider.notifier).chooseWorkspace(
          const WorkspaceChoice(id: 'another', name: 'Another facility', canCreate: true, canReadTickets: true));
      await tester.pumpAndSettle();
      await app.go('/knowledge');
      expect(_typed(tester, 'documents-search'), isEmpty);
      await app.go('/work');
      expect(find.byKey(const Key('work-activities')), findsOneWidget);
      expect(tester.widget<ChoiceChip>(find.byKey(const Key('work-activities'))).selected, isTrue,
          reason: 'Work opens on its first mode again');
    });
  });

  group('asset details', () {
    testWidgets('four tabs; a comment being written stays across them; actions where they were', (tester) async {
      final app = await start(tester);
      await app.go('/asset/$ionPumpUid');
      for (final t in ['overview', 'technical', 'relations', 'history']) {
        expect(find.byKey(Key('asset-tab-$t')), findsOneWidget);
      }
      expect(find.byKey(const Key('asset-edit')), findsOneWidget);
      expect(find.byKey(const Key('asset-report')), findsOneWidget);
      expect(find.byKey(const Key('asset-name')), findsOneWidget);

      await app.tap('asset-tab-history');
      await app.type('asset-comment-field', 'Bearing noise again');
      await app.tap('asset-tab-technical');
      expect(find.byKey(const Key('label-add')), findsOneWidget);
      await app.tap('asset-tab-relations');
      await app.tap('asset-tab-history');
      expect(_typed(tester, 'asset-comment-field'), 'Bearing noise again');
      expect(app.server.sent('POST', '/v1/assets/$ionPumpUid/comments'), isEmpty, reason: 'nothing sent by moving');
    });

    testWidgets("the tab chosen is the record's own: it comes back with it, not with another record", (tester) async {
      final app = await start(tester);
      await app.go('/asset/$ionPumpUid');
      await app.tap('asset-tab-relations');
      await app.go('/asset/$positionUid');
      final tabs = find.byType(TabBar);
      expect(tester.widget<TabBar>(tabs).controller!.index, 0, reason: 'another record opens on its Overview');
      await app.go('/asset/$ionPumpUid');
      expect(tester.widget<TabBar>(find.byType(TabBar)).controller!.index, 2, reason: 'this record kept Relations');
      expect(find.byKey(const Key('asset-relations-list')), findsOneWidget);
    });
  });

  group('map links', () {
    Map<String, Object?> point(String uid, String name, double lon, double lat) => {
          'type': 'Feature', 'id': uid, 'geometry': {'type': 'Point', 'coordinates': [lon, lat]},
          'properties': {'uid': uid, 'key': uid.toUpperCase(), 'name': name, 'type': 'Ion Pump',
            'workspace_id': workspaceId, 'status': 'Active', 'map_layer': 'equipment', 'role': 'position'},
        };

    void features(Running app) {
      app.server.routes['GET /v1/map/features'] = _json({'type': 'FeatureCollection', 'features': [
        point('pump-a', 'Pump A', 12.6726, 41.8217),
        point('pump-b', 'Pump B', 12.6900, 41.8300),
      ]});
      app.server.routes['GET /v1/map/extent'] = _json({'bbox': [12.67, 41.82, 12.70, 41.84]});
    }

    LatLng centre(WidgetTester tester) =>
        tester.widget<FlutterMap>(find.byKey(const Key('map'))).mapController!.camera.center;

    testWidgets("a direct link's new focus moves the map; Explore's own map keeps where it was left", (tester) async {
      final app = await start(tester);
      features(app);
      await app.tap('nav-explore');
      await app.tap('explore-map');
      final embedded = tester.widget<FlutterMap>(find.byKey(const Key('map'))).mapController!;
      embedded.move(const LatLng(41.85, 12.75), 15);
      await tester.pumpAndSettle();

      // A record's "Open the map here" covers Explore with a map of its own, and goes back to it.
      final router = _container(tester).read(routerProvider);
      router.push('/map?focus=pump-a');
      await tester.pumpAndSettle();
      expect(centre(tester).latitude, closeTo(41.8217, 1e-4));
      router.pop();
      await tester.pumpAndSettle();
      expect(centre(tester).latitude, closeTo(41.85, 1e-6), reason: "Explore's map is where the person left it");
      expect(centre(tester).longitude, closeTo(12.75, 1e-6));

      // A direct link to the map, then another with a new focus: the same map moves there.
      await app.go('/map?focus=pump-a');
      expect(centre(tester).latitude, closeTo(41.8217, 1e-4));
      final shown = tester.state(find.byType(FlutterMap));
      await app.go('/map?focus=pump-b');
      expect(tester.state(find.byType(FlutterMap)), same(shown), reason: 'the same map, updated in place');
      expect(centre(tester).latitude, closeTo(41.8300, 1e-4));
      expect(centre(tester).longitude, closeTo(12.6900, 1e-4));
    });
  });

  group('contextual Ask', () {
    Future<(Running, _Voice)> ask(WidgetTester tester) async {
      final voice = _Voice();
      final app = await start(tester, overrides: [voiceProvider.overrideWithValue(voice)], prepare: (s) {
        s.routes['GET /v1/ai/status'] = _json({'configured': true, 'enabled': true, 'validated': true, 'model': 'm'});
        s.routes['POST /v1/ai/chat'] = _answer;
      });
      return (app, voice);
    }

    testWidgets('opened from a record: its reference, loaded from the server, goes with the question and is shown',
        (tester) async {
      final (app, _) = await ask(tester);
      await app.go('/asset/$ionPumpUid');
      await tester.scrollUntilVisible(find.byKey(const Key('asset-ask')), 300,
          scrollable: find.descendant(of: find.byKey(const Key('asset-body-list')), matching: find.byType(Scrollable)).first);
      await app.tap('asset-ask');
      expect(find.text('About SLICE-20463F-IP-0001 — Ion pump gun area 2'), findsOneWidget);

      await app.type('ask-input', 'When was it last serviced?');
      await app.tap('ask-send');
      final sent = app.server.sent('POST', '/v1/ai/chat').single['question'] as String;
      expect(sent, contains('uid $ionPumpUid'));
      expect(sent, contains('key SLICE-20463F-IP-0001'));
      expect(sent, contains('"Ion pump gun area 2"'));
      expect(sent, endsWith('When was it last serviced?'));
      expect(find.byKey(const Key('ask-turn-about')), findsOneWidget);
      expect(tester.widget<Text>(find.byKey(const Key('ask-turn-about'))).data, contains('uid $ionPumpUid'));
      expect(find.text('It was serviced in May.'), findsOneWidget);
    });

    testWidgets('a name in the link is never shown; another workspace is refused and nothing is asked',
        (tester) async {
      final (app, _) = await ask(tester);
      await app.go('/ask?asset=$ionPumpUid&ws=$workspaceId&name=Spoofed%20name');
      expect(find.textContaining('Spoofed'), findsNothing);
      expect(find.text('About SLICE-20463F-IP-0001 — Ion pump gun area 2'), findsOneWidget);

      await app.go('/ask?asset=$positionUid&ws=elsewhere');
      expect(find.textContaining('another workspace'), findsOneWidget);
      expect(tester.widget<IconButton>(find.byKey(const Key('ask-send'))).onPressed, isNull,
          reason: 'not asked as if about nothing');
      await app.type('ask-input', 'What is it?');
      await tester.testTextInput.receiveAction(TextInputAction.send);
      await tester.pumpAndSettle();
      expect(app.server.sent('POST', '/v1/ai/chat'), isEmpty);
      expect(app.server.requests.where((r) => r.url.path == '/v1/assets/$positionUid'), isEmpty,
          reason: 'a record of another workspace is not even read');
    });

    testWidgets('removing the record starts a new conversation', (tester) async {
      final (app, _) = await ask(tester);
      await app.go('/ask?asset=$ionPumpUid&ws=$workspaceId');
      await app.type('ask-input', 'Where is it?');
      await app.tap('ask-send');
      expect(find.text('It was serviced in May.'), findsOneWidget);

      await tester.tap(find.byTooltip('Ask about nothing in particular'));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('ask-context')), findsNothing);
      expect(find.text('It was serviced in May.'), findsNothing, reason: 'a new conversation');
      await app.type('ask-input', 'Anything open?');
      await app.tap('ask-send');
      final last = app.server.sent('POST', '/v1/ai/chat').last;
      expect(last['question'], 'Anything open?');
      expect(last['conversation_id'], isNull);
    });

    testWidgets("leaving Ask stops its own dictation, and only what it started", (tester) async {
      final (app, voice) = await ask(tester);
      await app.tap('nav-ask');
      await app.tap('nav-home');
      expect((voice.stops, voice.quiets), (0, 0), reason: 'nothing of Ask was playing: nothing is stopped');

      await app.tap('nav-ask');
      await app.tap('ask-mic');
      expect(voice.listens, 1);
      await app.tap('nav-work');
      expect(voice.stops, 1, reason: 'its dictation stops with it out of sight');
      expect(voice.quiets, 0, reason: 'it was not speaking: another screen\'s voice is left alone');
    });
  });

  group('acquisition', () {
    testWidgets('the scanner leads to the other ways to capture, not when choosing a label', (tester) async {
      final app = await start(tester);
      await app.tap('nav-work'); // Scan is in every destination's toolbar
      await app.tap('shell-scan');
      expect(find.byKey(const Key('scan-typed')), findsOneWidget);
      await app.tap('scan-acquire');
      expect(find.byKey(const Key('capture-hub')), findsOneWidget);
      expect(find.byKey(const Key('scan-typed')), findsNothing, reason: 'the scanner, and its camera, are gone');
      expect(app.photos.taken, 0);

      await app.go('/asset/$ionPumpUid');
      await app.tap('asset-tab-technical');
      await app.tap('label-add');
      await app.tap('label-scan');
      expect(find.byKey(const Key('scan-typed')), findsOneWidget);
      expect(find.byKey(const Key('scan-acquire')), findsNothing, reason: 'choosing a label stays a choice');
    });
  });
}
