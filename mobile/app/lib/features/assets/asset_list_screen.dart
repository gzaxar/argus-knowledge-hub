import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/providers.dart';
import '../../data/browse_repository.dart';
import '../../widgets/common.dart';
import '../../widgets/sort_menu.dart';
import '../../widgets/type_tree.dart';
import '../shell/app_shell.dart';
import '../shell/section_header.dart';

/// The workspace's equipment, a page at a time: searched by key or name, narrowed to a type and everything
/// below it, or to what is in a place (a building, a room, a rack — however deep), sorted by name or by when it
/// was created or last changed.
class AssetListScreen extends ConsumerStatefulWidget {
  const AssetListScreen({super.key, this.inside, this.insideName});

  /// Opened on what is in this place (from a record's "Everything in …").
  final String? inside;
  final String? insideName;

  @override
  ConsumerState<AssetListScreen> createState() => _AssetListScreenState();
}

class _AssetListScreenState extends ConsumerState<AssetListScreen> {
  final _rows = <AssetRow>[];
  final _scroll = ScrollController();
  final _search = TextEditingController();
  Timer? _typing;
  /// Also what other workspaces share (a catalogue's vendors and product models). Off: the workspace's own
  /// equipment, what is worked on here — unless a type is chosen, which shows all of that type.
  bool _shared = false;
  String _q = '';
  String? _type;
  late ({String uid, String name})? _place =
      widget.inside == null ? null : (uid: widget.inside!, name: widget.insideName ?? 'the place');
  ListOrder _order = const ListOrder(SortBy.name);
  int _total = 0;
  bool _loading = false;
  Object? _error;
  int _generation = 0; // a reload started after this page was asked for makes the page obsolete

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() {
      if (_scroll.position.extentAfter < 400) _more();
    });
    WidgetsBinding.instance.addPostFrameCallback((_) => _reload());
  }

  @override
  void didUpdateWidget(AssetListScreen old) {
    super.didUpdateWidget(old);
    if (widget.inside != old.inside) {
      _place = widget.inside == null ? null : (uid: widget.inside!, name: widget.insideName ?? 'the place');
      _reload();
    }
  }

  Future<void> _choosePlace() async {
    final chosen = await showModalBottomSheet<({String uid, String name})>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => const _PlacePicker(),
    );
    if (chosen != null) {
      _place = chosen;
      _reload();
    }
  }

  @override
  void dispose() {
    _scroll.dispose();
    _search.dispose();
    _typing?.cancel();
    super.dispose();
  }

  Future<void> _reload() async {
    _generation++;
    setState(() {
      _rows.clear();
      _total = 0;
      _error = null;
      _loading = false;
    });
    await _more();
  }

  Future<void> _more() async {
    if (_loading || (_rows.isNotEmpty && _rows.length >= _total)) return;
    final generation = _generation;
    setState(() => _loading = true);
    try {
      final page = await ref
          .read(browseRepositoryProvider)
          .assets(schemaUid: _type, q: _q, order: _order, offset: _rows.length, inside: _place?.uid,
              own: !_shared && _type == null && _place == null);
      if (!mounted || generation != _generation) return;
      setState(() {
        _rows.addAll(page.rows);
        _total = page.total;
      });
    } catch (e) {
      if (mounted && generation == _generation) setState(() => _error = e);
    } finally {
      if (mounted && generation == _generation) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tree = ref.watch(typeTreeProvider('objects')).value;
    final counts = ref.watch(assetTypeCountsProvider).value ?? const {};
    ref.listen(workspaceIdProvider, (_, _) => _reload());
    return Scaffold(
      appBar: fieldSectionAppBar(
        context,
        leading: const ShellMenuButton(),
        title: const Text('Assets'),
        actions: [
          SortMenu(order: _order, onChanged: (o) {
            _order = o;
            _reload();
          }),
          IconButton(
            key: const Key('assets-register'),
            tooltip: 'Register equipment',
            icon: const Icon(Icons.add_box_outlined),
            onPressed: () => context.push('/register'),
          ),
          PopupMenuButton<String>(
            key: const Key('assets-menu'),
            tooltip: 'More',
            onSelected: (to) => context.push(to),
            itemBuilder: (_) => const [
              PopupMenuItem(
                key: Key('assets-census'),
                value: '/census',
                child: ListTile(leading: Icon(Icons.dns_outlined), title: Text('Survey a rack'),
                    subtitle: Text('From photos: its units, the rack too'), contentPadding: EdgeInsets.zero),
              ),
            ],
          ),
        ],
      ),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
          child: TextField(
            key: const Key('assets-search'),
            controller: _search,
            decoration: InputDecoration(
              prefixIcon: const Icon(Icons.search),
              hintText: 'Key, name, label, serial or inventory',
              border: const OutlineInputBorder(),
              isDense: true,
              suffixIcon: _search.text.isEmpty
                  ? null
                  : IconButton(
                      key: const Key('assets-search-clear'),
                      tooltip: 'Clear',
                      icon: const Icon(Icons.clear),
                      onPressed: () {
                        _typing?.cancel();
                        _search.clear();
                        _q = '';
                        _reload();
                      },
                    ),
            ),
            onChanged: (v) {
              setState(() {}); // the clear button comes and goes
              _typing?.cancel();
              _typing = Timer(const Duration(milliseconds: 350), () {
                _q = v;
                _reload();
              });
            },
          ),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
          // Full width, from the left: the column would otherwise centre the filters.
          child: SizedBox(width: double.infinity, child: Wrap(spacing: 8, runSpacing: 4,
              crossAxisAlignment: WrapCrossAlignment.center, children: [
            ConstrainedBox(
              constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width - 32),
              child: TypeFilterButton(
                tree: tree,
                selected: _type,
                counts: counts,
                onSelected: (t) {
                  _type = t;
                  _reload();
                },
              ),
            ),
            ConstrainedBox(
              constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width - 32),
              child: _place == null
                  ? TextButton.icon(
                      key: const Key('assets-where'),
                      onPressed: _choosePlace,
                      icon: const Icon(Icons.place_outlined, size: 18),
                      label: const Text('Anywhere'),
                    )
                  : InputChip(
                      key: const Key('assets-where'),
                      avatar: const Icon(Icons.place_outlined, size: 18),
                      label: Text('In ${_place!.name}', overflow: TextOverflow.ellipsis),
                      onPressed: _choosePlace,
                      onDeleted: () {
                        _place = null;
                        _reload();
                      },
                    ),
            ),
            if (_type == null && _place == null)
              FilterChip(
                key: const Key('assets-shared'),
                label: const Text('Shared catalogue'),
                tooltip: 'Also the vendors, product models and records other workspaces share',
                selected: _shared,
                onSelected: (v) {
                  _shared = v;
                  _reload();
                },
              ),
            if (_total > 0) Text('$_total', key: const Key('assets-total'), style: Theme.of(context).textTheme.bodySmall),
          ])),
        ),
        Expanded(
          child: RefreshIndicator(
            onRefresh: _reload,
            child: _error != null && _rows.isEmpty
                ? ListView(children: [ProblemView(_error!, onRetry: _reload)])
                : ListView.builder(
                    key: const Key('assets-list'),
                    controller: _scroll,
                    physics: const AlwaysScrollableScrollPhysics(),
                    itemCount: _rows.length + 1,
                    itemBuilder: (context, i) {
                      if (i == _rows.length) {
                        if (_loading) {
                          return const Padding(
                              padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator()));
                        }
                        if (_rows.isEmpty) {
                          return const Padding(
                              padding: EdgeInsets.all(32), child: Center(child: Text('No equipment matches.')));
                        }
                        return const SizedBox(height: 88);
                      }
                      return _AssetTile(_rows[i], order: _order);
                    },
                  ),
          ),
        ),
      ]),
    );
  }
}

class _AssetTile extends ConsumerWidget {
  const _AssetTile(this.a, {required this.order});

  final AssetRow a;
  final ListOrder order;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final when = order.by == SortBy.created ? a.createdAt : a.updatedAt;
    final retired = a.status == 'Retired';
    return ListTile(
      key: Key('asset-${a.uid}'),
      leading: Icon(typeIcon(a.type), color: retired ? Theme.of(context).colorScheme.outline : null),
      title: Text(a.name.isEmpty ? a.key : a.name, maxLines: 1, overflow: TextOverflow.ellipsis),
      subtitle: Text(keyed(ref.watch(showKeysProvider), a.key, [a.type, if (a.shared) 'shared', if (retired) 'retired']),
          maxLines: 1, overflow: TextOverflow.ellipsis),
      trailing: when == null || order.by == SortBy.name
          ? null
          : Text(formatWhenDate(when), style: Theme.of(context).textTheme.bodySmall),
      onTap: () => context.push('/asset/${a.uid}'),
    );
  }
}

/// Choosing a place to look in: the workspace's places (buildings, rooms, areas, racks), searched by name or key.
class _PlacePicker extends ConsumerStatefulWidget {
  const _PlacePicker();

  @override
  ConsumerState<_PlacePicker> createState() => _PlacePickerState();
}

class _PlacePickerState extends ConsumerState<_PlacePicker> {
  Timer? _typing;
  String _q = '';
  Future<AssetPage>? _page;

  @override
  void initState() {
    super.initState();
    _search();
  }

  void _search() => _page = ref.read(browseRepositoryProvider).assets(q: _q, places: true);

  @override
  void dispose() {
    _typing?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: SizedBox(
        height: MediaQuery.of(context).size.height * 0.7,
        child: Column(children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
            child: TextField(
              key: const Key('place-search'),
              autofocus: true,
              decoration: const InputDecoration(
                  prefixIcon: Icon(Icons.search), hintText: 'A building, room, area or rack', isDense: true,
                  border: OutlineInputBorder()),
              onChanged: (v) {
                _typing?.cancel();
                _typing = Timer(const Duration(milliseconds: 300), () {
                  if (!mounted) return;
                  setState(() {
                    _q = v;
                    _search();
                  });
                });
              },
            ),
          ),
          Expanded(
            child: FutureBuilder<AssetPage>(
              future: _page,
              builder: (context, snap) {
                if (snap.hasError) return ProblemView(snap.error!, onRetry: () => setState(_search));
                if (!snap.hasData) return const Center(child: CircularProgressIndicator());
                final rows = snap.data!.rows;
                if (rows.isEmpty) return const Center(child: Text('No place matches.'));
                return ListView.builder(
                  itemCount: rows.length,
                  itemBuilder: (context, i) => ListTile(
                    key: Key('place-choice-${rows[i].uid}'),
                    leading: const Icon(Icons.meeting_room_outlined),
                    title: Text(rows[i].name.isEmpty ? rows[i].key : rows[i].name),
                    subtitle: Text(rows[i].type),
                    onTap: () => Navigator.pop(
                        context, (uid: rows[i].uid, name: rows[i].name.isEmpty ? rows[i].key : rows[i].name)),
                  ),
                );
              },
            ),
          ),
        ]),
      ),
    );
  }
}
