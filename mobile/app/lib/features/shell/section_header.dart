import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/providers.dart';
import 'app_shell.dart';

/// Forgets what a destination retained — results, filters, selections, visited modes — when the server, the
/// workspace or the signed-in identity changes. A token refresh alone keeps it all (fieldScopeProvider).
class FieldSessionBoundary extends ConsumerWidget {
  const FieldSessionBoundary({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) =>
      KeyedSubtree(key: ValueKey(ref.watch(fieldScopeProvider)), child: child);
}

/// One mode of a destination (Explore's Assets, Map, Nearby…): a real feature screen, with a stable id.
class FieldSectionTab {
  const FieldSectionTab({required this.id, required this.label, required this.child});

  final String id;
  final String label;
  final Widget child;
}

/// A destination's modes. Each is built only when first opened — entering Explore never asks for the phone's
/// location — and kept afterwards, with its searches, filters and scroll position. A hidden mode takes no focus,
/// runs no tickers and flies no Hero. [selected], when given (from a link), chooses the mode.
class FieldSectionView extends StatefulWidget {
  FieldSectionView({super.key, required this.title, required this.tabs, this.tools = const [], this.selected, this.link})
      : assert(tabs.isNotEmpty);

  final String title;
  final List<FieldSectionTab> tabs;
  final List<Widget> tools;
  final String? selected;

  /// The link that opened it: another link to a mode chooses that mode again, even after the person chose another.
  final String? link;

  @override
  State<FieldSectionView> createState() => _FieldSectionViewState();
}

class _FieldSectionViewState extends State<FieldSectionView> {
  late String _selected = _valid(widget.selected) ?? widget.tabs.first.id;
  late final Set<String> _visited = {_selected};

  String? _valid(String? id) => id != null && widget.tabs.any((t) => t.id == id) ? id : null;

  @override
  void didUpdateWidget(FieldSectionView old) {
    super.didUpdateWidget(old);
    final available = widget.tabs.map((t) => t.id).toSet();
    _visited.retainAll(available);
    // A link to another mode chooses it; the same link again leaves the person's own choice alone.
    if ((widget.selected != old.selected || widget.link != old.link) && _valid(widget.selected) != null) {
      _selected = widget.selected!;
    }
    if (!available.contains(_selected)) _selected = widget.tabs.first.id;
    _visited.add(_selected);
  }

  void _choose(String id) {
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _selected = id;
      _visited.add(id);
    });
  }

  @override
  Widget build(BuildContext context) {
    // Taller with enlarged text, so the chips' labels are never clipped.
    final height = (MediaQuery.textScalerOf(context).scale(14) + 34).clamp(52.0, 110.0).toDouble();
    final navigation = PreferredSize(
      preferredSize: Size.fromHeight(height),
      child: SizedBox(
        height: height,
        child: Row(children: [
          Expanded(
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 12),
              child: Row(children: [
                for (final tab in widget.tabs)
                  Padding(
                    padding: const EdgeInsets.only(right: 6),
                    child: ChoiceChip(
                      key: Key(tab.id),
                      label: Text(tab.label),
                      selected: _selected == tab.id,
                      showCheckmark: false,
                      onSelected: (_) => _choose(tab.id),
                    ),
                  ),
              ]),
            ),
          ),
          ...widget.tools,
          if (widget.tools.isNotEmpty) const SizedBox(width: 8),
        ]),
      ),
    );
    return IndexedStack(
      index: widget.tabs.indexWhere((t) => t.id == _selected),
      children: [
        for (final tab in widget.tabs)
          // Each mode's toolbar carries the modes only while it is the one shown: one set of chips on screen,
          // and none in a hidden mode.
          FieldSectionScope(
            key: ValueKey('mode-${tab.id}'),
            title: widget.title,
            navigation: navigation,
            active: tab.id == _selected,
            child: HiddenWhenInactive(
              active: tab.id == _selected,
              child: _visited.contains(tab.id) ? tab.child : const SizedBox.shrink(),
            ),
          ),
      ],
    );
  }
}

/// What is kept but not shown: no focus, no tickers (animations, a hands-free Ask, a scanner), no Hero.
class HiddenWhenInactive extends StatelessWidget {
  const HiddenWhenInactive({super.key, required this.active, required this.child});

  final bool active;
  final Widget child;

  @override
  Widget build(BuildContext context) => HeroMode(
        enabled: active,
        child: TickerMode(enabled: active, child: ExcludeFocus(excluding: !active, child: child)),
      );
}

/// A destination's title and modes, for the toolbar of the feature screen it hosts: one toolbar, no second
/// Scaffold, the feature keeping its own actions, forms, filters and button.
class FieldSectionScope extends InheritedWidget {
  const FieldSectionScope(
      {super.key, required this.title, required this.navigation, this.active = true, required super.child});

  final String title;
  final PreferredSizeWidget navigation;
  final bool active;

  static FieldSectionScope? maybeOf(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<FieldSectionScope>();

  @override
  bool updateShouldNotify(FieldSectionScope old) =>
      title != old.title || navigation != old.navigation || active != old.active;
}

/// A feature's toolbar: in a destination, its title, the menu, the modes and Scan; opened on its own (a legacy
/// route pushed over the frame), its own title and back button as before.
AppBar fieldSectionAppBar(
  BuildContext context, {
  Widget? leading,
  required Widget title,
  List<Widget>? actions,
  PreferredSizeWidget? bottom,
}) {
  final section = FieldSectionScope.maybeOf(context);
  // A low window (a phone on its side): the modes take the title's place rather than a row of their own.
  if (section != null && section.active && AppShell.short(MediaQuery.sizeOf(context))) {
    return AppBar(
      leading: const ShellMenuButton(),
      titleSpacing: 0,
      title: section.navigation,
      actions: [...?actions, const ShellScanButton()],
      bottom: bottom,
    );
  }
  final PreferredSizeWidget? navigation = section == null || !section.active
      ? bottom
      : PreferredSize(
          preferredSize: Size.fromHeight(section.navigation.preferredSize.height + (bottom?.preferredSize.height ?? 0)),
          child: Column(mainAxisSize: MainAxisSize.min, children: [section.navigation, ?bottom]),
        );
  return AppBar(
    leading: section == null ? leading : const ShellMenuButton(),
    title: section == null ? title : Text(section.title, maxLines: 1, overflow: TextOverflow.ellipsis),
    actions: [...?actions, if (section != null) const ShellScanButton()],
    bottom: navigation,
  );
}

/// Scan a label, from every destination.
class ShellScanButton extends StatelessWidget {
  const ShellScanButton({super.key});

  @override
  Widget build(BuildContext context) => IconButton(
        key: const Key('shell-scan'),
        tooltip: 'Scan label',
        icon: const Icon(Icons.qr_code_scanner),
        onPressed: () => context.push('/scan'),
      );
}

/// One tap on a link to a destination's mode, from inside the app. The same link tapped again is another tap: it
/// chooses its mode again even after the person chose another (the address alone would not change).
class LinkTap {
  LinkTap();
}

/// Go to a destination's mode (a cockpit count, "Everything in this room"): the mode chosen, its filters set.
void goToMode(BuildContext context, String location) => context.go(location, extra: LinkTap());

/// The link a destination was opened with, as FieldSectionView compares it: the address, and the tap.
String linkOf(GoRouterState st) =>
    st.extra is LinkTap ? '${st.uri}#${identityHashCode(st.extra)}' : st.uri.toString();
