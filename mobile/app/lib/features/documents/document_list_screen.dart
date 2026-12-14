import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/providers.dart';
import '../../domain/models.dart';
import '../../data/browse_repository.dart';
import '../../widgets/common.dart';
import '../../widgets/sort_menu.dart';
import '../../widgets/type_tree.dart';
import '../shell/app_shell.dart';
import '../shell/section_header.dart';

/// The workspace's documents, searchable by title, code or text, and by where they stand in their review (the
/// cockpit's "Awaiting approval" opens those in review). One with nothing published yet is marked so — a draft is
/// never something to work from (flutter-app-design §5.5).
class DocumentListScreen extends ConsumerStatefulWidget {
  const DocumentListScreen({super.key, this.status});

  /// draft, in_review, approved, published or overdue (its review date is past); null: any.
  final String? status;

  @override
  ConsumerState<DocumentListScreen> createState() => _DocumentListScreenState();
}

class _DocumentListScreenState extends ConsumerState<DocumentListScreen> {
  String _q = '';
  String _text = ''; // the search sent to the server, once typing stops
  Timer? _typing;
  String? _type;
  late String? _status = widget.status;
  ListOrder _order = ListOrder.byUpdate;

  @override
  void didUpdateWidget(DocumentListScreen old) {
    super.didUpdateWidget(old);
    if (widget.status != old.status) _status = widget.status; // the cockpit opened it on another status
  }

  @override
  void dispose() {
    _typing?.cancel();
    super.dispose();
  }

  bool _inStatus(DocumentListItem d) => switch (_status) {
        null => true,
        'overdue' => d.reviewOverdue,
        final s => d.state == s,
      };

  @override
  Widget build(BuildContext context) {
    final r = ref.watch(documentListProvider);
    final inText = _text.length < 3 ? null : ref.watch(documentTextSearchProvider(_text));
    final tree = ref.watch(typeTreeProvider('documents')).value;
    final counts = <String, int>{};
    for (final d in r.value ?? const <DocumentListItem>[]) {
      if (d.documentTypeUid != null && !d.retired) {
        counts[d.documentTypeUid!] = (counts[d.documentTypeUid!] ?? 0) + 1;
      }
    }
    final inType = _type == null || tree == null ? null : tree.subtree(_type!);
    return Scaffold(
      appBar: fieldSectionAppBar(
        context,
        leading: const ShellMenuButton(),
        title: const Text('Documents'),
        actions: [
          IconButton(
            key: const Key('documents-dictate'),
            tooltip: 'Dictate a document',
            icon: const Icon(Icons.mic_none),
            onPressed: () => context.push('/documents/reshape?dictate=1'),
          ),
          IconButton(
            key: const Key('documents-reshape'),
            tooltip: 'Rework from raw text',
            icon: const Icon(Icons.auto_fix_high),
            onPressed: () => context.push('/documents/reshape'),
          ),
          SortMenu(order: _order, onChanged: (o) => setState(() => _order = o)),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        key: const Key('documents-new'),
        heroTag: 'documents-new', // the tabs stay mounted together: each its own hero
        onPressed: () => context.push('/documents/new'),
        icon: const Icon(Icons.add),
        label: const Text('New document'),
      ),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
          child: TextField(
            key: const Key('documents-search'),
            decoration: InputDecoration(
                prefixIcon: const Icon(Icons.search),
                hintText: 'Search title, code or text',
                suffixIcon: inText != null && inText.isLoading
                    ? const Padding(padding: EdgeInsets.all(14), child: SizedBox.square(dimension: 16,
                        child: CircularProgressIndicator(strokeWidth: 2)))
                    : null),
            onChanged: (v) {
              setState(() => _q = v.trim().toLowerCase());
              _typing?.cancel();
              _typing = Timer(const Duration(milliseconds: 400), () {
                if (mounted) setState(() => _text = v.trim());
              });
            },
          ),
        ),
        SingleChildScrollView(
          key: const Key('documents-status'),
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: Row(children: [
            for (final (value, label) in _statuses)
              Padding(
                padding: const EdgeInsets.only(right: 6),
                child: ChoiceChip(
                  key: Key('documents-status-${value ?? 'any'}'),
                  label: Text(label),
                  selected: _status == value,
                  onSelected: (_) => setState(() => _status = value),
                ),
              ),
          ]),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: Align(
            alignment: Alignment.centerLeft,
            child: TypeFilterButton(
              tree: tree,
              selected: _type,
              counts: counts,
              onSelected: (t) => setState(() => _type = t),
            ),
          ),
        ),
        Expanded(
          child: r.when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (e, _) => ProblemView(e, onRetry: () => ref.invalidate(documentListProvider)),
            data: (all) {
              final textHits = inText?.value ?? const <String>{};
              final shown = all
                  .where((d) => !d.retired)
                  .where(_inStatus)
                  .where((d) => _q.isEmpty || d.title.toLowerCase().contains(_q) || d.code.toLowerCase().contains(_q) ||
                      textHits.contains(d.uid))
                  .where((d) => inType == null || inType.contains(d.documentTypeUid))
                  .toList()
                ..sort((a, b) => _order.compare(a, b,
                    name: (d) => d.title, created: (d) => d.createdAt, updated: (d) => d.updatedAt));
              if (shown.isEmpty) return const Center(child: Text('No documents match.'));
              return RefreshIndicator(
                onRefresh: () async => ref.invalidate(documentListProvider),
                child: ListView.separated(
                  key: const Key('documents-list'),
                  padding: const EdgeInsets.only(bottom: 88),
                  itemCount: shown.length,
                  separatorBuilder: (_, _) => const Divider(height: 1),
                  itemBuilder: (context, i) => _DocumentTile(shown[i],
                      inText: _q.isNotEmpty && !shown[i].title.toLowerCase().contains(_q) &&
                          !shown[i].code.toLowerCase().contains(_q)),
                ),
              );
            },
          ),
        ),
      ]),
    );
  }
}

const _statuses = <(String?, String)>[
  (null, 'Any'),
  ('draft', 'Draft'),
  ('in_review', 'In review'),
  ('approved', 'Approved'),
  ('published', 'Published'),
  ('overdue', 'Review overdue'),
];

const _stateLabel = {'draft': 'draft', 'in_review': 'in review', 'approved': 'approved', 'published': 'published'};

class _DocumentTile extends ConsumerWidget {
  const _DocumentTile(this.d, {this.inText = false});

  final DocumentListItem d;
  final bool inText; // found in its text, not its title or code

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    final here = ref.watch(workspaceIdProvider);
    final shared = !d.shared ? null : (d.workspaceId == null || d.workspaceId == here ? 'shared' : 'shared from ${d.workspaceId}');
    return ListTile(
      key: Key('document-${d.uid}'),
      leading: Icon(d.published ? Icons.description_outlined : Icons.edit_note,
          color: d.published ? theme.colorScheme.primary : theme.colorScheme.outline),
      title: Text(d.title, maxLines: 2, overflow: TextOverflow.ellipsis),
      subtitle: Text(keyed(ref.watch(showKeysProvider), d.code, [
        d.published ? 'published' : 'not published yet',
        if (d.state != null && d.state != 'published' && d.published) 'new revision ${_stateLabel[d.state] ?? d.state}',
        if (!d.published && d.state == 'in_review') 'in review',
        if (!d.published && d.state == 'approved') 'approved',
        if (d.reviewOverdue) 'review overdue',
        if (inText) 'found in its text',
        shared,
      ])),
      onTap: () => context.push('/document/${d.uid}'),
    );
  }
}
