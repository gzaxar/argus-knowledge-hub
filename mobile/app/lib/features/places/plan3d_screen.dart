import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:webview_flutter/webview_flutter.dart';

import '../../app/providers.dart';

/// A plan in 3D, in the app: the web's own 3D view (its page /embed/plans/:uid/3d) in a web view, signed in with
/// the app's session — handed to the page in memory once it is ready, never put in its address. What it selects
/// opens here; [focus] is selected and gone to when it opens ([inUid], the room or rack it is in, when it has no
/// point of its own).
class Plan3DScreen extends ConsumerWidget {
  const Plan3DScreen({super.key, required this.planUid, this.focus, this.inUid});

  final String planUid;
  final String? focus;
  final String? inUid;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final page = ref.read(activeConfigProvider).webLink('/embed/plans/$planUid/3d', {
      'focus': ?focus,
      'in': ?inUid,
    });
    return Scaffold(
      appBar: AppBar(title: const Text('3D')),
      body: ref.watch(embeddedPageProvider)(context, ref, page),
    );
  }
}

/// Builds the web view of an embedded page; replaced in tests, where there is no platform web view.
typedef EmbeddedPageBuilder = Widget Function(BuildContext context, WidgetRef ref, Uri page);

final embeddedPageProvider = Provider<EmbeddedPageBuilder>((_) => (context, ref, page) => _EmbeddedPage(page: page));

class _EmbeddedPage extends ConsumerStatefulWidget {
  const _EmbeddedPage({required this.page});

  final Uri page;

  @override
  ConsumerState<_EmbeddedPage> createState() => _EmbeddedPageState();
}

class _EmbeddedPageState extends ConsumerState<_EmbeddedPage> {
  late final WebViewController _web;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _web = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..addJavaScriptChannel('ArgusApp', onMessageReceived: (m) => _message(m.message))
      ..setNavigationDelegate(NavigationDelegate(
        // Only the web app's own pages: the sign-in handed over never reaches another site.
        onNavigationRequest: (r) => Uri.tryParse(r.url)?.host == widget.page.host
            ? NavigationDecision.navigate
            : NavigationDecision.prevent,
        onPageFinished: (_) => setState(() => _loading = false),
        onWebResourceError: (e) {
          if (e.isForMainFrame ?? true) setState(() => _error = e.description);
        },
      ))
      ..loadRequest(widget.page);
  }

  Future<void> _message(String raw) async {
    final m = jsonDecode(raw);
    if (m is! Map) return;
    if (m['ready'] == true) {
      // The page is ready for the sign-in: a fresh one, to the page of the web app's own host only.
      final api = ref.read(apiServiceProvider);
      await api.ensureFresh?.call();
      final s = ref.read(sessionProvider).value;
      final at = Uri.tryParse(await _web.currentUrl() ?? '');
      if (s == null || at?.host != widget.page.host) return;
      final cfg = jsonEncode({'baseUrl': api.base, 'token': s.accessToken, 'workspaceId': s.workspaceId});
      await _web.runJavaScript('window.argusEmbed && window.argusEmbed($cfg);');
    } else if (m['rack'] is String && mounted) {
      // "Open the rack" in the 3D view: the rack's elevation here, on the unit selected.
      context.push(Uri(path: '/rack/${m['rack']}', queryParameters: {'unit': ?m['unit'] as String?}).toString());
    } else if (m['open'] is String && mounted) {
      context.push('/asset/${m['open']}');
    } else if (m['close'] == true && mounted) {
      context.pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_error != null) {
      return Center(
          child: Padding(padding: const EdgeInsets.all(24), child: Text('The 3D view could not be opened: $_error')));
    }
    return Stack(children: [
      WebViewWidget(controller: _web),
      if (_loading) const LinearProgressIndicator(),
    ]);
  }
}
