import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../app/providers.dart';
import '../home/home_screen.dart' show signOut;
import 'section_header.dart' show HiddenWhenInactive;

/// The app's frame: five destinations — Home, Explore, Work, Knowledge, Ask — each keeping its place while another
/// is open, along the bottom on a phone and in a rail at the side on a window at least 840 × 480; and a drawer for
/// the person and the app — account and workspace, settings, about, help. A record opened from any of them covers
/// the frame, as a page of its own.
class AppShell extends ConsumerWidget {
  const AppShell({super.key, required this.shell});

  final StatefulNavigationShell shell;

  static const destinations = [
    (key: 'nav-home', icon: Icons.home_outlined, selected: Icons.home, label: 'Home'),
    (key: 'nav-explore', icon: Icons.explore_outlined, selected: Icons.explore, label: 'Explore'),
    (key: 'nav-work', icon: Icons.handyman_outlined, selected: Icons.handyman, label: 'Work'),
    (key: 'nav-knowledge', icon: Icons.menu_book_outlined, selected: Icons.menu_book, label: 'Knowledge'),
    (key: 'nav-ask', icon: Icons.smart_toy_outlined, selected: Icons.smart_toy, label: 'Ask'),
  ];

  /// A rail at the side from this window size up (Material's expanded width, and room for its destinations) —
  /// and on any low, wide window (a phone turned on its side), where a bar along the bottom would take the height
  /// the content needs.
  static bool wide(Size size) =>
      (size.width >= 840 && size.height >= 480) || (short(size) && size.width >= 600 && size.width > size.height);

  /// Too low for a toolbar, a row of modes and a bar along the bottom: the toolbar is made compact.
  static bool short(Size size) => size.height < 480;

  void _go(int i) => shell.goBranch(i, initialLocation: i == shell.currentIndex);

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final body = _NewsWhileOpen(child: shell);
    if (wide(MediaQuery.sizeOf(context))) {
      return Scaffold(
        key: shellScaffoldKey,
        drawer: const AppDrawer(),
        body: Row(children: [
          SafeArea(
            right: false,
            child: SingleChildScrollView(
              child: IntrinsicHeight(
                child: NavigationRail(
                  key: const Key('nav-rail'),
                  selectedIndex: shell.currentIndex,
                  labelType: NavigationRailLabelType.all,
                  onDestinationSelected: _go,
                  destinations: [
                    for (final d in destinations)
                      NavigationRailDestination(
                          icon: Icon(d.icon, key: Key(d.key)), selectedIcon: Icon(d.selected), label: Text(d.label)),
                  ],
                ),
              ),
            ),
          ),
          const VerticalDivider(width: 1),
          Expanded(child: body),
        ]),
      );
    }
    return Scaffold(
      key: shellScaffoldKey,
      drawer: const AppDrawer(),
      body: body,
      // Enlarged text grows the labels up to where five still fit side by side; the pages themselves follow it
      // all the way.
      bottomNavigationBar: MediaQuery.withClampedTextScaling(
        maxScaleFactor: 1.4,
        child: NavigationBar(
          key: const Key('nav-bar'),
          selectedIndex: shell.currentIndex,
          labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
          onDestinationSelected: _go,
          destinations: [
            for (final d in destinations)
              NavigationDestination(
                  key: Key(d.key), icon: Icon(d.icon), selectedIcon: Icon(d.selected), label: d.label),
          ],
        ),
      ),
    );
  }
}

/// The destinations' navigators, one shown: those hidden kept as they were, without focus, tickers or Heroes
/// (StatefulShellRoute's navigatorContainerBuilder).
Widget shellBranches(BuildContext context, StatefulNavigationShell shell, List<Widget> children) => IndexedStack(
      index: shell.currentIndex,
      children: [
        for (final (i, child) in children.indexed)
          Offstage(
            offstage: i != shell.currentIndex,
            child: HiddenWhenInactive(active: i == shell.currentIndex, child: child),
          ),
      ],
    );

/// The frame's scaffold, so a destination's own app bar can open the drawer that belongs to the frame.
final shellScaffoldKey = GlobalKey<ScaffoldState>();

/// The menu button a destination's app bar leads with.
class ShellMenuButton extends StatelessWidget {
  const ShellMenuButton({super.key});

  @override
  Widget build(BuildContext context) => IconButton(
        key: const Key('nav-menu'),
        tooltip: 'Menu',
        icon: const Icon(Icons.menu),
        onPressed: () => shellScaffoldKey.currentState?.openDrawer(),
      );
}

class AppDrawer extends ConsumerWidget {
  const AppDrawer({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(sessionProvider).value;
    final config = ref.watch(activeConfigProvider);
    final features = ref.watch(workspaceFeaturesProvider).value;
    final hasMap = features == null || features.contains('map');
    final theme = Theme.of(context);
    void open(String path) {
      Navigator.pop(context);
      context.push(path);
    }

    return NavigationDrawer(
      key: const Key('app-drawer'),
      selectedIndex: null,
      children: [
        DrawerHeader(
          decoration: BoxDecoration(color: theme.colorScheme.primaryContainer),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.end, children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(12),
              child: Image.asset('assets/branding/argus_icon.png', width: 48, height: 48),
            ),
            const SizedBox(height: 8),
            Text('ARGUS Field', style: theme.textTheme.titleLarge?.copyWith(color: theme.colorScheme.onPrimaryContainer)),
            if (session?.userLabel != null)
              Text(session!.userLabel!, style: TextStyle(color: theme.colorScheme.onPrimaryContainer)),
            if (session?.workspaceName != null)
              Text('Workspace: ${session!.workspaceName}',
                  style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onPrimaryContainer)),
          ]),
        ),
        const _Section('Account'),
        _Item('drawer-workspace', Icons.swap_horiz, 'Switch workspace', () => open('/workspace')),
        _Item('drawer-inbox', Icons.notifications_none, 'Notifications', () => open('/inbox')),
        _Item('drawer-outbox', Icons.cloud_upload_outlined, 'Unsent changes', () => open('/outbox')),
        _Item('drawer-reviews', Icons.rule, 'Review items', () => open('/reviews')),
        _Item('drawer-signout', Icons.logout, 'Sign out', () {
          Navigator.pop(context);
          signOut(context, ref);
        }),
        const Divider(indent: 28, endIndent: 28),
        const _Section('App'),
        _Item('drawer-overview', Icons.insights_outlined, 'Workspace overview', () => open('/overview')),
        _Item('drawer-acquire', Icons.add_a_photo_outlined, 'Capture and acquire', () => open('/acquire')),
        _Item('drawer-capture', Icons.mic_none, 'Capture by voice', () => open('/capture')),
        _Item('drawer-query', Icons.manage_search, 'Advanced query', () => open('/query')),
        if (hasMap) ...[
          _Item('drawer-map', Icons.map_outlined, 'Map', () => open('/map')),
          _Item('drawer-nearby', Icons.near_me_outlined, 'Near me', () => open('/nearby')),
          _Item('drawer-location-reviews', Icons.edit_location_alt_outlined, 'Locations to review',
              () => open('/location-reviews')),
        ],
        _Item('drawer-settings', Icons.settings_outlined, 'Settings', () => open('/settings')),
        _Item('drawer-help', Icons.help_outline, 'Help', () {
          Navigator.pop(context);
          launchUrl(Uri.https(config.linkHost.isEmpty ? Uri.parse(config.apiBase).host : config.linkHost, '/help'),
              mode: LaunchMode.externalApplication);
        }),
        _Item('drawer-about', Icons.info_outline, 'About and diagnostics', () => open('/diagnostics')),
        _Item('drawer-privacy', Icons.privacy_tip_outlined, 'Privacy policy', () {
          Navigator.pop(context);
          launchUrl(config.privacyPolicy, mode: LaunchMode.externalApplication);
        }),
        Padding(
          padding: const EdgeInsets.fromLTRB(28, 16, 28, 16),
          child: Text('Version ${config.appVersion}', style: theme.textTheme.bodySmall),
        ),
      ],
    );
  }
}

class _Section extends StatelessWidget {
  const _Section(this.title);
  final String title;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(28, 16, 16, 8),
        child: Text(title, style: Theme.of(context).textTheme.titleSmall),
      );
}

class _Item extends StatelessWidget {
  const _Item(this.k, this.icon, this.label, this.onTap);
  final String k;
  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: 12),
        child: ListTile(
          key: Key(k),
          leading: Icon(icon),
          title: Text(label),
          shape: const StadiumBorder(),
          onTap: onTap,
        ),
      );
}


/// While the app is open — when it comes back to the front, and every couple of minutes — it asks for news:
/// the bell, "Your tickets" and, when the person turned it on, a phone notification for what is new. The
/// background check (phone_notifications.dart) covers the app closed.
class _NewsWhileOpen extends ConsumerStatefulWidget {
  const _NewsWhileOpen({required this.child});

  final Widget child;

  @override
  ConsumerState<_NewsWhileOpen> createState() => _NewsWhileOpenState();
}

class _NewsWhileOpenState extends ConsumerState<_NewsWhileOpen> with WidgetsBindingObserver {
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    final every = ref.read(phoneNotifierProvider).whileOpenEvery;
    if (every != null) _timer = Timer.periodic(every, (_) => _check());
  }

  @override
  void dispose() {
    _timer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _check();
  }

  Future<void> _check() async {
    if (!mounted) return;
    await ref.read(phoneNotifierProvider).checkNow(ref.read(activeConfigProvider));
    if (!mounted) return;
    ref.invalidate(notificationsProvider);
    ref.invalidate(myWorkProvider);
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
