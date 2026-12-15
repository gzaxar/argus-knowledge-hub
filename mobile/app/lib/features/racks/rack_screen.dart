import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/providers.dart';
import '../../core/problem.dart';
import '../../data/api_service.dart';
import '../../widgets/common.dart';

// ------------------------------------------------------------------------------------------------ the data

/// One mounting in a rack: a device over some units, a shelf (and what stands on it), a reserved space, a 0U strip.
class RackMount {
  const RackMount({required this.uid, required this.kind, required this.heightU, required this.face,
      this.startU, this.shelfUid, this.label, this.assetUid, this.assetKey, this.assetName, this.assetType});

  final String uid;
  final String kind; // device | shelf | reserved | zero_u
  final int? startU;
  final int heightU;
  final String face; // front | rear | both
  final String? shelfUid;
  final String? label;
  final String? assetUid, assetKey, assetName, assetType;

  /// It takes units of the rack (not a 0U strip, not something on a shelf).
  bool get takesUnits => kind != 'zero_u' && shelfUid == null && startU != null;
  int get topU => (startU ?? 0) + heightU - 1;
  bool on(String side) => face == side || face == 'both';
  String get title => assetName ?? label ?? switch (kind) { 'shelf' => 'Shelf', 'reserved' => 'Reserved', _ => kind };

  static RackMount fromJson(Map<String, Object?> m) {
    final a = m['asset'] is Map ? (m['asset'] as Map).cast<String, Object?>() : const <String, Object?>{};
    return RackMount(
      uid: '${m['uid']}',
      kind: '${m['kind'] ?? 'device'}',
      startU: (m['start_u'] as num?)?.toInt(),
      heightU: (m['height_u'] as num?)?.toInt() ?? 1,
      face: '${m['face'] ?? 'front'}',
      shelfUid: m['shelf_uid']?.toString(),
      label: m['label']?.toString(),
      assetUid: a['uid']?.toString(),
      assetKey: a['key']?.toString(),
      assetName: a['name']?.toString(),
      assetType: a['type']?.toString(),
    );
  }
}

/// A rack as its elevation shows it: its units, what is mounted where, what is free, what is wrong.
class RackView {
  const RackView({required this.uid, required this.name, required this.units, required this.mounts,
      this.key, this.usedFront = 0, this.usedRear = 0, this.problems = const [], this.planUid, this.planName,
      this.unplaced = const []});

  final String uid;
  final String? key;
  final String name;
  final int units;
  final List<RackMount> mounts;
  final int usedFront, usedRear;
  final List<String> problems;
  final String? planUid, planName;
  final List<({String uid, String name, String type})> unplaced;

  List<RackMount> onShelf(String shelf) => [for (final m in mounts) if (m.shelfUid == shelf) m];

  static RackView fromJson(Map<String, Object?> m) {
    Map<String, Object?> map(Object? o) => o is Map ? o.cast<String, Object?>() : const {};
    List<Object?> list(Object? o) => o is List ? o : const [];
    final rack = map(m['rack']), used = map(m['used_units']), plan = map(m['plan']);
    return RackView(
      uid: '${rack['uid']}',
      key: rack['key']?.toString(),
      name: '${rack['name'] ?? rack['key'] ?? ''}',
      units: (rack['units'] as num?)?.toInt() ?? 42,
      mounts: [for (final x in list(m['mountings'])) RackMount.fromJson(map(x))],
      usedFront: (used['front'] as num?)?.toInt() ?? 0,
      usedRear: (used['rear'] as num?)?.toInt() ?? 0,
      problems: [for (final p in list(m['problems'])) '${map(p)['message'] ?? ''}'],
      planUid: plan['uid']?.toString(),
      planName: plan['name']?.toString(),
      unplaced: [
        for (final u in list(m['unplaced']).map(map))
          (uid: '${u['uid']}', name: '${u['name'] ?? u['key'] ?? ''}', type: '${u['type'] ?? ''}'),
      ],
    );
  }
}

/// Where a unit is mounted: its rack, its units and its face.
typedef RackPlace = ({String rackUid, String rackName, int? startU, int heightU, String face, String kind});

class RackRepository {
  RackRepository(this._api);
  final ApiService _api;

  Future<RackView> rack(String uid) async {
    final r = await _api.json((c) => c.invokeAPI('/v1/racks/${Uri.encodeComponent(uid)}', 'GET', [], null, {}, {}, null));
    return RackView.fromJson(r is Map ? r.cast<String, Object?>() : const {});
  }

  /// The rack a unit is mounted in; null when it is in none (or one this person may not see).
  Future<RackPlace?> of(String assetUid) async {
    final r = await _api.json(
        (c) => c.invokeAPI('/v1/racks/of/${Uri.encodeComponent(assetUid)}', 'GET', [], null, {}, {}, null));
    if (r is! Map || r['rack'] is! Map) return null;
    final rack = (r['rack'] as Map).cast<String, Object?>();
    return (
      rackUid: '${rack['uid']}',
      rackName: '${rack['name'] ?? rack['key'] ?? ''}',
      startU: (r['start_u'] as num?)?.toInt(),
      heightU: (r['height_u'] as num?)?.toInt() ?? 1,
      face: '${r['face'] ?? 'front'}',
      kind: '${r['kind'] ?? 'device'}',
    );
  }
}

final rackRepositoryProvider = Provider((ref) => RackRepository(ref.watch(apiServiceProvider)));

final rackProvider = FutureProvider.autoDispose.family<RackView, String>((ref, uid) {
  ref.watch(workspaceIdProvider);
  return ref.watch(rackRepositoryProvider).rack(uid);
});

final rackOfProvider = FutureProvider.autoDispose.family<RackPlace?, String>((ref, uid) async {
  ref.watch(workspaceIdProvider);
  try {
    return await ref.watch(rackRepositoryProvider).of(uid);
  } on Problem {
    return null; // a server without racks, or none to see: nothing to show
  }
});

/// "U12" or "U12–U13".
String unitsText(int? start, int height) =>
    start == null ? '' : height <= 1 ? 'U$start' : 'U$start–U${start + height - 1}';

// ------------------------------------------------------------------------------------------------ the screen

/// A rack, in the field: its units from the top down, front or rear, with what is mounted in each — devices,
/// shelves and what stands on them, reserved space, free space — its 0U strips, what is said to be in it but not
/// placed yet, and what is wrong. A unit opens its record; [unit] (from a record's "In rack…") is highlighted and
/// shown, on its face. The rack itself is changed by surveying it.
class RackScreen extends ConsumerStatefulWidget {
  const RackScreen({super.key, required this.uid, this.unit});

  final String uid;
  final String? unit;

  @override
  ConsumerState<RackScreen> createState() => _RackScreenState();
}

class _RackScreenState extends ConsumerState<RackScreen> {
  String? _face; // front | rear; null until the rack is known (the highlighted unit's face, else front)
  final _unitKey = GlobalKey();
  bool _shown = false;

  Future<void> _survey() async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      final c = await ref.read(censusRepositoryProvider).start(rackUid: widget.uid);
      ref.invalidate(openCensusesProvider);
      if (mounted) context.push('/census/${c.uid}');
    } on Problem catch (p) {
      messenger.showSnackBar(SnackBar(content: Text(p.message)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final r = ref.watch(rackProvider(widget.uid));
    final v = r.value;
    if (v != null && _face == null) {
      final hit = v.mounts.where((m) => m.assetUid == widget.unit || m.uid == widget.unit).firstOrNull;
      final shelf = hit?.shelfUid == null ? null : v.mounts.where((m) => m.uid == hit!.shelfUid).firstOrNull;
      _face = (shelf ?? hit)?.face == 'rear' ? 'rear' : 'front';
    }
    if (v != null && widget.unit != null && !_shown) {
      _shown = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        final c = _unitKey.currentContext;
        if (c != null) Scrollable.ensureVisible(c, alignment: 0.3, duration: const Duration(milliseconds: 300));
      });
    }
    return Scaffold(
      appBar: AppBar(title: Text(v?.name ?? 'Rack'), actions: [
        if (v != null)
          IconButton(
            key: const Key('rack-record'),
            tooltip: 'The rack\'s record',
            icon: const Icon(Icons.info_outline),
            onPressed: () => context.push('/asset/${widget.uid}'),
          ),
      ]),
      body: r.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => ProblemView(e, onRetry: () => ref.invalidate(rackProvider(widget.uid))),
        data: (v) => RefreshIndicator(
          onRefresh: () async => ref.invalidate(rackProvider(widget.uid)),
          child: ListView(key: const Key('rack-body'), padding: const EdgeInsets.only(bottom: 32), children: [
            ListTile(
              title: Text('${v.units}U · ${v.usedFront}U used at the front · ${v.usedRear}U at the rear'),
              subtitle: v.key == null || v.key == v.name ? null : Text(v.key!),
            ),
            for (final p in v.problems.where((p) => p.isNotEmpty))
              NoticeBar(icon: Icons.warning_amber, text: p, severe: true),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Wrap(spacing: 8, runSpacing: 4, children: [
                if (v.planUid != null) ...[
                  OutlinedButton.icon(
                    key: const Key('rack-plan'),
                    onPressed: () => context.push('/plan/${v.planUid}?asset=${v.uid}'),
                    icon: const Icon(Icons.layers_outlined),
                    label: const Text('On the plan'),
                  ),
                  OutlinedButton.icon(
                    key: const Key('rack-3d'),
                    onPressed: () => context.push(Uri(path: '/plan/${v.planUid}/3d',
                        queryParameters: {'focus': widget.unit ?? v.uid, 'in': v.uid}).toString()),
                    icon: const Icon(Icons.view_in_ar_outlined),
                    label: const Text('In 3D'),
                  ),
                ],
                OutlinedButton.icon(
                  key: const Key('rack-survey'),
                  onPressed: _survey,
                  icon: const Icon(Icons.photo_camera_outlined),
                  label: const Text('Survey this rack'),
                ),
              ]),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
              child: SegmentedButton<String>(
                key: const Key('rack-face'),
                segments: const [
                  ButtonSegment(value: 'front', label: Text('Front')),
                  ButtonSegment(value: 'rear', label: Text('Rear')),
                ],
                selected: {_face ?? 'front'},
                onSelectionChanged: (s) => setState(() => _face = s.first),
              ),
            ),
            _Elevation(rack: v, face: _face ?? 'front', unit: widget.unit, unitKey: _unitKey),
            ..._zeroU(v),
            ..._unplaced(v),
          ]),
        ),
      ),
    );
  }

  List<Widget> _zeroU(RackView v) {
    final strips = v.mounts.where((m) => m.kind == 'zero_u').toList();
    if (strips.isEmpty) return const [];
    return [
      SectionHeader('Without units (0U)', trailing: '${strips.length}'),
      for (final m in strips) _MountTile(m, highlighted: m.assetUid == widget.unit),
    ];
  }

  List<Widget> _unplaced(RackView v) {
    if (v.unplaced.isEmpty) return const [];
    return [
      SectionHeader('Said to be in it, not placed yet', trailing: '${v.unplaced.length}'),
      for (final u in v.unplaced)
        ListTile(
          key: Key('rack-unplaced-${u.uid}'),
          leading: Icon(typeIcon(u.type)),
          title: Text(u.name),
          subtitle: Text(u.type),
          onTap: () => context.push('/asset/${u.uid}'),
        ),
    ];
  }
}

/// The rack's units on one face, from the top down: each mounting as tall as its units, free units as thin rows.
class _Elevation extends StatelessWidget {
  const _Elevation({required this.rack, required this.face, required this.unit, required this.unitKey});

  final RackView rack;
  final String face;
  final String? unit;
  final GlobalKey unitKey;

  static const double unitHeight = 30;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final mounts = [for (final m in rack.mounts) if (m.takesUnits && m.on(face)) m];
    final byTop = {for (final m in mounts) m.topU: m};
    final rows = <Widget>[];
    var u = rack.units;
    while (u >= 1) {
      final m = byTop[u];
      if (m != null) {
        final onShelf = m.kind == 'shelf' ? rack.onShelf(m.uid) : const <RackMount>[];
        final lit = m.assetUid != null && m.assetUid == unit || onShelf.any((s) => s.assetUid == unit);
        rows.add(_Block(
          key: lit ? unitKey : Key('rack-mount-${m.uid}'),
          mount: m,
          onShelf: onShelf,
          height: m.heightU * unitHeight,
          highlighted: lit,
          unit: unit,
        ));
        u -= m.heightU;
        continue;
      }
      // Free units: one or two as rows of their own; a longer run in one row, its extent said (a phone has no
      // height to spare for empty units).
      var low = u;
      while (low - 1 >= 1 && !byTop.containsKey(low - 1) && !mounts.any((x) => x.startU! <= low - 1 && x.topU >= low - 1)) {
        low--;
      }
      final run = u - low + 1;
      final faint = theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.outline);
      Widget freeRow(int top, String text) => SizedBox(
            key: Key('rack-free-$top'),
            height: unitHeight,
            child: Row(children: [
              SizedBox(width: 44, child: Text('U$top', style: faint)),
              Expanded(
                child: Container(
                  alignment: Alignment.centerLeft,
                  decoration: BoxDecoration(border: Border(
                      bottom: BorderSide(color: theme.colorScheme.outlineVariant.withValues(alpha: 0.6)))),
                  child: Text(text, style: faint),
                ),
              ),
            ]),
          );
      if (run >= 3) {
        rows.add(freeRow(u, 'U$low–U$u · ${run}U free'));
      } else {
        for (var k = u; k >= low; k--) {
          rows.add(freeRow(k, ''));
        }
      }
      u = low - 1;
    }
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12),
      child: Container(
        key: const Key('rack-elevation'),
        padding: const EdgeInsets.fromLTRB(4, 6, 8, 6),
        decoration: BoxDecoration(
          border: Border.all(color: theme.colorScheme.outline, width: 2),
          borderRadius: BorderRadius.circular(6),
        ),
        child: Column(children: rows),
      ),
    );
  }
}

class _Block extends StatelessWidget {
  const _Block({super.key, required this.mount, required this.onShelf, required this.height,
      required this.highlighted, required this.unit});

  final RackMount mount;
  final List<RackMount> onShelf;
  final double height;
  final bool highlighted;
  final String? unit;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final m = mount;
    final reserved = m.kind == 'reserved';
    final colour = reserved
        ? theme.colorScheme.surfaceContainerHighest
        : m.kind == 'shelf'
            ? theme.colorScheme.secondaryContainer
            : theme.colorScheme.primaryContainer;
    final onColour = m.kind == 'shelf' ? theme.colorScheme.onSecondaryContainer : theme.colorScheme.onPrimaryContainer;
    return SizedBox(
      height: height,
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        SizedBox(
          width: 44,
          child: Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text('U${m.topU}', style: theme.textTheme.bodySmall),
          ),
        ),
        Expanded(
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 1),
            child: Material(
              color: colour,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(4),
                side: highlighted ? BorderSide(color: theme.colorScheme.error, width: 3) : BorderSide.none,
              ),
              clipBehavior: Clip.antiAlias,
              child: InkWell(
                onTap: m.assetUid == null ? null : () => context.push('/asset/${m.assetUid}'),
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                  child: Row(children: [
                    if (height >= 30) ...[
                      Icon(m.kind == 'shelf' ? Icons.shelves : reserved ? Icons.block : typeIcon(m.assetType ?? ''),
                          size: 18, color: onColour),
                      const SizedBox(width: 6),
                    ],
                    Expanded(
                      child: Column(mainAxisAlignment: MainAxisAlignment.center,
                          crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(m.title, maxLines: 1, overflow: TextOverflow.ellipsis,
                            style: TextStyle(color: onColour, fontWeight: FontWeight.w600)),
                        if (height >= 56 || onShelf.isNotEmpty)
                          Text(
                            onShelf.isEmpty
                                ? [unitsText(m.startU, m.heightU), if (m.face == 'both') 'both faces', ?m.assetType]
                                    .where((x) => x.isNotEmpty).join(' · ')
                                : 'On it: ${onShelf.map((s) => s.title).join(', ')}',
                            maxLines: (height / 18).floor().clamp(1, 4),
                            overflow: TextOverflow.ellipsis,
                            style: theme.textTheme.bodySmall?.copyWith(color: onColour),
                          ),
                      ]),
                    ),
                    if (m.heightU > 1 && height < 56)
                      Text('${m.heightU}U', style: theme.textTheme.bodySmall?.copyWith(color: onColour)),
                  ]),
                ),
              ),
            ),
          ),
        ),
      ]),
    );
  }
}

class _MountTile extends StatelessWidget {
  const _MountTile(this.m, {this.highlighted = false});

  final RackMount m;
  final bool highlighted;

  @override
  Widget build(BuildContext context) => ListTile(
        key: Key('rack-zero-${m.uid}'),
        leading: Icon(typeIcon(m.assetType ?? ''),
            color: highlighted ? Theme.of(context).colorScheme.error : null),
        title: Text(m.title),
        subtitle: Text([m.face, ?m.assetType].join(' · ')),
        onTap: m.assetUid == null ? null : () => context.push('/asset/${m.assetUid}'),
      );
}

/// On a record's page: the rack it is mounted in, where, and the rack opened on it; for a rack, its elevation.
class RackOfTile extends ConsumerWidget {
  const RackOfTile({super.key, required this.uid, required this.isRack});

  final String uid;
  final bool isRack;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (isRack) {
      return ListTile(
        key: const Key('asset-open-rack'),
        leading: const Icon(Icons.dns_outlined),
        title: const Text('Open the rack'),
        subtitle: const Text('Its units, front and rear, and what is mounted in each'),
        trailing: const Icon(Icons.chevron_right),
        onTap: () => context.push('/rack/$uid'),
      );
    }
    final at = ref.watch(rackOfProvider(uid)).value;
    if (at == null) return const SizedBox.shrink();
    return ListTile(
      key: const Key('asset-in-rack'),
      leading: const Icon(Icons.dns_outlined),
      title: Text('In rack ${at.rackName}'),
      subtitle: Text([
        if (at.kind == 'zero_u') '0U' else unitsText(at.startU, at.heightU),
        if (at.startU != null || at.kind == 'zero_u') at.face,
      ].where((x) => x.isNotEmpty).join(' · ')),
      trailing: const Icon(Icons.chevron_right),
      onTap: () => context.push(Uri(path: '/rack/${at.rackUid}', queryParameters: {'unit': uid}).toString()),
    );
  }
}
