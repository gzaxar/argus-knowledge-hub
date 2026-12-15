import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../domain/capture.dart';
import 'package:uuid/uuid.dart';

import '../../widgets/follow_button.dart';
import '../../widgets/location_section.dart';
import '../../app/providers.dart';
import '../../app/queue.dart';
import '../../data/command_queue.dart';
import '../../core/problem.dart';
import '../../domain/models.dart';
import '../../widgets/auth_image.dart';
import '../../widgets/attach_menu.dart';
import '../../widgets/attachment_open.dart';
import '../../widgets/common.dart';
import '../../widgets/related_by_meaning.dart';
import '../../widgets/photo_text.dart';
import '../../widgets/rich_content.dart';
import 'relation_graph_screen.dart';
import '../racks/rack_screen.dart' show RackOfTile;
import '../../widgets/export_menu.dart';

/// Equipment or a Position, next to the machine, in four tabs (flutter-app-design §5.3):
/// - Overview: what it is, where it is, what is installed there now (or where this unit is installed), what to do
///   about it, its open tickets and documents;
/// - Technical: its labels (one can be read from a photo), attributes and references, vendor, files;
/// - Relations: what it connects to, in and out, and the graph;
/// - History: earlier installations, comments and what changed.
/// The tab chosen and each tab's scroll position are kept per server, workspace and record; a comment being
/// written stays while another tab is looked at.
class AssetScreen extends ConsumerStatefulWidget {
  const AssetScreen({super.key, required this.uid});

  final String uid;

  @override
  ConsumerState<AssetScreen> createState() => _AssetScreenState();
}

/// What each record's page had while the app runs: its tab and its tabs' scroll positions, by server, workspace
/// and record — the last few dozen.
class AssetPages {
  final _pages = <String, ({int tab, PageStorageBucket bucket})>{};

  ({int tab, PageStorageBucket bucket}) of(String scope) {
    final kept = _pages.remove(scope) ?? (tab: 0, bucket: PageStorageBucket());
    _pages[scope] = kept; // most recent last
    while (_pages.length > 40) {
      _pages.remove(_pages.keys.first);
    }
    return kept;
  }

  void setTab(String scope, int tab) => _pages[scope] = (tab: tab, bucket: of(scope).bucket);
}

final assetPagesProvider = Provider<AssetPages>((_) => AssetPages());

class _AssetScreenState extends ConsumerState<AssetScreen> with TickerProviderStateMixin {
  late String _scope;
  late TabController _tabs;

  @override
  void initState() {
    super.initState();
    _scope = _scopeOf();
    _tabs = _controller();
  }

  String _scopeOf() => '${ref.read(fieldScopeProvider)}|${widget.uid}';

  TabController _controller() {
    final pages = ref.read(assetPagesProvider);
    final c = TabController(length: 4, vsync: this, initialIndex: pages.of(_scope).tab);
    c.addListener(() => pages.setTab(_scope, c.index));
    return c;
  }

  void _rescope() {
    final scope = _scopeOf();
    if (scope == _scope) return;
    // Another record, workspace or server in the same page: its own tab and positions, not this one's.
    _scope = scope;
    _tabs.dispose();
    _tabs = _controller();
  }

  @override
  void didUpdateWidget(AssetScreen old) {
    super.didUpdateWidget(old);
    if (old.uid != widget.uid) _rescope();
  }

  @override
  void dispose() {
    _tabs.dispose();
    super.dispose();
  }

  Future<void> _refresh() async {
    final uid = widget.uid;
    ref.invalidate(assetCommentsProvider(uid));
    ref.invalidate(assetHistoryProvider(uid));
    ref.invalidate(assetAttachmentsProvider(uid));
    ref.invalidate(assetLabelsProvider(uid));
    final _ = await ref.refresh(assetDetailProvider(uid).future);
  }

  @override
  Widget build(BuildContext context) {
    ref.listen(fieldScopeProvider, (_, _) => setState(_rescope));
    final uid = widget.uid;
    final r = ref.watch(assetDetailProvider(uid));
    return Scaffold(
      appBar: AppBar(
        title: Text(r.value?.name ?? 'Record'),
        actions: [
          if (r.value != null) FollowButton(subject: 'asset', uid: uid),
          if (r.value != null) ExportMenu(kind: ExportKind.asset, uid: uid, name: r.value!.key),
          if (r.value != null && r.value!.recordStatus != 'Merged')
            IconButton(
              key: const Key('asset-edit'),
              tooltip: 'Edit',
              icon: const Icon(Icons.edit_outlined),
              onPressed: () => context.push('/asset/$uid/edit'),
            ),
        ],
        bottom: r.value == null
            ? null
            : TabBar(controller: _tabs, isScrollable: true, tabAlignment: TabAlignment.start, tabs: const [
                Tab(key: Key('asset-tab-overview'), text: 'Overview'),
                Tab(key: Key('asset-tab-technical'), text: 'Technical'),
                Tab(key: Key('asset-tab-relations'), text: 'Relations'),
                Tab(key: Key('asset-tab-history'), text: 'History'),
              ]),
      ),
      floatingActionButton: r.value == null
          ? null
          : FloatingActionButton.extended(
              key: const Key('asset-report'),
              onPressed: () => context.push('/report/$uid'),
              icon: const Icon(Icons.report_problem_outlined),
              label: const Text('Report a problem'),
            ),
      body: r.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => ProblemView(e, onRetry: () => ref.invalidate(assetDetailProvider(uid))),
        data: (a) => PageStorage(
          key: ValueKey(_scope),
          bucket: ref.read(assetPagesProvider).of(_scope).bucket,
          child: _AssetBody(a, tabs: _tabs, onRefresh: _refresh),
        ),
      ),
    );
  }
}

/// Ask ARGUS about a record: Ask, with the record as its context — named there only once loaded from this
/// server and checked to be of this workspace.
void askAbout(BuildContext context, WidgetRef ref, String uid) {
  final session = ref.read(sessionProvider).value;
  context.go(Uri(path: '/ask', queryParameters: {
    'asset': uid,
    'ws': ?session?.workspaceId,
    'server': ?Uri.tryParse(ref.read(activeConfigProvider).apiBase)?.host,
  }).toString());
}

class _AssetBody extends ConsumerStatefulWidget {
  const _AssetBody(this.a, {required this.tabs, required this.onRefresh});

  final AssetDetail a;
  final TabController tabs;
  final Future<void> Function() onRefresh;

  @override
  ConsumerState<_AssetBody> createState() => _AssetBodyState();
}

class _AssetBodyState extends ConsumerState<_AssetBody> {
  final _comment = TextEditingController();
  String _commentKey = const Uuid().v4();
  bool _sending = false;

  AssetDetail get a => widget.a;

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  Future<void> _sendComment() async {
    final text = _comment.text.trim();
    if (text.isEmpty) return;
    final session = ref.read(sessionProvider).value;
    setState(() => _sending = true);
    try {
      await ref.read(assetRepositoryProvider).comment(a.uid, _commentKey, session?.userLabel ?? 'field app', text);
      _comment.clear();
      _commentKey = const Uuid().v4();
      ref.invalidate(assetCommentsProvider(a.uid));
    } on Problem catch (p) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(p.message)));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final current = a.current;
    final allDefs = ref.watch(schemaAttributesProvider(a.schemaUid)).value ?? const <AttributeDef>[];
    final defsByKey = {for (final d in oneVendorField(allDefs, a.attributes, form: false)) d.key: d};
    // One vendor: of the two fields a Product Model keeps, only the one oneVendorField shows.
    final hiddenVendor = allDefs.map((d) => d.key).where((k) => (k == 'vendor' || k == 'vendor_ref') && !defsByKey.containsKey(k)).toSet();
    final attrs = a.attributes.entries
        .where((e) => e.value != null && e.value.toString().isNotEmpty && !hiddenVendor.contains(e.key))
        .toList();
    final openTickets = a.tickets.where((t) => t.open).toList();
    final comments = ref.watch(assetCommentsProvider(a.uid)).value ?? const [];
    final history = ref.watch(assetHistoryProvider(a.uid)).value ?? const [];
    final attachments = ref.watch(assetAttachmentsProvider(a.uid)).value ?? const [];
    final activity = [
      ...comments.map((c) => _Activity(at: c.at, icon: Icons.chat_bubble_outline, author: c.author, text: c.body)),
      ...history.map((h) => _Activity(at: h.at, icon: Icons.history, author: h.author, text: h.details, kind: h.type)),
    ]..sort((x, y) => (y.at ?? DateTime(0)).compareTo(x.at ?? DateTime(0)));

    // Each tab's scroll position is kept, per server, workspace and record (the bucket AssetScreen gives).
    Widget tab(String id, List<Widget> children) => KeyedSubtree(
          key: PageStorageKey('asset-tab-$id'),
          child: RefreshIndicator(
            onRefresh: widget.onRefresh,
            child: ListView(
              key: Key(id == 'overview' ? 'asset-body-list' : 'asset-$id-list'),
              padding: const EdgeInsets.only(bottom: 96),
              children: children,
            ),
          ),
        );

    return TabBarView(controller: widget.tabs, children: [
      tab('overview', [
      if (a.recordStatus == 'Merged')
        const NoticeBar(icon: Icons.merge_type, text: 'This record was merged into another. Use the surviving record.', severe: true),
      if (a.restricted != null)
        NoticeBar(icon: Icons.lock_outline, text: 'Restricted: ${a.restricted}. Do not share its details.'),
      if (a.processing)
        const NoticeBar(icon: Icons.sync, text: 'ARGUS is still processing recent changes. Relations may be incomplete.'),
      Padding(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (a.avatarIconUid != null) ...[
            ClipRRect(
              borderRadius: BorderRadius.circular(8),
              child: AuthImage(a.avatarIconUid!, width: 56, height: 56, fit: BoxFit.cover),
            ),
            const SizedBox(width: 12),
          ],
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(a.name, key: const Key('asset-name'), style: theme.textTheme.headlineSmall),
              const SizedBox(height: 6),
              Wrap(spacing: 8, runSpacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
                // A rack, a room, a building is a place things are in, not equipment.
                StatusChip(a.isPosition ? 'Position' : a.typePath.contains('Location') ? 'Place' : 'Equipment',
                    tone: theme.colorScheme.primary),
                StatusChip(a.type),
                if (a.recordStatus != 'Active') StatusChip(a.recordStatus, tone: theme.colorScheme.error),
                if (ref.watch(showKeysProvider)) SelectableText(a.key, style: theme.textTheme.bodySmall),
              ]),
              if (a.typePath.length > 1) ...[
                const SizedBox(height: 6),
                Text(a.typePath.join(' › '), style: theme.textTheme.bodySmall),
              ],
            ]),
          ),
        ]),
      ),
      LocationSection(uid: a.uid),
      // A rack: its elevation; a unit: the rack it is mounted in, and where.
      RackOfTile(uid: a.uid, isRack: a.type.toLowerCase().contains('rack') || a.typePath.contains('Rack')),
      SectionHeader(a.isPosition ? 'Installed here now' : 'Installed at now'),
      if (current.isEmpty)
        ListTile(
          leading: const Icon(Icons.remove_circle_outline),
          title: Text(a.isPosition ? 'Nothing is recorded as installed here.' : 'Not recorded as installed anywhere.'),
        )
      else
        for (final i in current) _installation(context, i),
      if (a.isPosition)
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: Align(
            alignment: Alignment.centerLeft,
            child: OutlinedButton.icon(
              key: const Key('asset-replace'),
              onPressed: () => context.push('/replace/${a.uid}'),
              icon: const Icon(Icons.swap_horiz),
              label: Text(current.isEmpty ? 'Install a unit' : 'Replace the unit'),
            ),
          ),
        ),
      Padding(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
        child: Align(
          alignment: Alignment.centerLeft,
          child: FilledButton.tonalIcon(
            key: const Key('asset-capture'),
            onPressed: () => context.push(Uri(path: '/capture', queryParameters: {
              'asset': a.uid,
              'label': [a.key, a.name].where((x) => x.isNotEmpty).join(' — '),
            }).toString()),
            icon: const Icon(Icons.mic),
            label: const Text('Capture by voice: a fault, or work done'),
          ),
        ),
      ),
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16),
        child: Align(
          alignment: Alignment.centerLeft,
          child: TextButton.icon(
            key: const Key('asset-write-document'),
            onPressed: () => context.push('/documents/new?asset=${a.uid}'),
            icon: const Icon(Icons.note_add_outlined),
            label: const Text('Write a document about it'),
          ),
        ),
      ),
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16),
        child: Align(
          alignment: Alignment.centerLeft,
          child: TextButton.icon(
            key: const Key('asset-ask'),
            onPressed: () => askAbout(context, ref, a.uid),
            icon: const Icon(Icons.smart_toy_outlined),
            label: const Text('Ask ARGUS about it'),
          ),
        ),
      ),
      SectionHeader('Open tickets', trailing: '${openTickets.length} of ${a.tickets.length}'),
      if (openTickets.isEmpty) const ListTile(title: Text('No open tickets.')),
      for (final t in openTickets)
        ListTile(
          leading: const Icon(Icons.confirmation_number_outlined),
          title: Text(t.title, maxLines: 2, overflow: TextOverflow.ellipsis),
          subtitle: Text([t.state, if (t.priority != null) t.priority].join(' · ')),
          onTap: () => context.push('/ticket/${t.uid}'),
        ),
      SectionHeader('Documents', trailing: '${a.documents.length}'),
      if (a.documents.isEmpty) const ListTile(title: Text('No documents apply.')),
      for (final d in a.documents)
        ListTile(
          leading: Icon(d.reviewOverdue ? Icons.warning_amber : Icons.description_outlined,
              color: d.reviewOverdue ? theme.colorScheme.error : null),
          title: Text(keyed(ref.watch(showKeysProvider), d.code, [d.title]), maxLines: 2, overflow: TextOverflow.ellipsis),
          subtitle: Text([d.state ?? 'no revision', if (d.reviewOverdue) 'review overdue'].join(' · ')),
          onTap: () => context.push('/document/${d.uid}'),
        ),
      ]),
      tab('technical', [
      _Labels(asset: a),
      if (attrs.isNotEmpty) ...[
        const SectionHeader('Attributes'),
        for (final e in attrs)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(defsByKey[e.key]?.name ?? e.key, style: theme.textTheme.labelMedium?.copyWith(color: theme.colorScheme.outline)),
              const SizedBox(height: 2),
              defsByKey[e.key]?.type == 'reference' && e.value is String
                  ? _ReferenceValue(e.value as String)
                  : e.value is Map || e.value is List
                      ? SelectableText(e.value.toString())
                      : RichContent('${e.value}'),
            ]),
          ),
      ],
      SectionHeader('Files', trailing: '${attachments.length}'),
      if (attachments.isEmpty) const ListTile(title: Text('No files yet.')),
      if (attachments.isNotEmpty)
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: Wrap(spacing: 8, runSpacing: 8, children: [
            for (final f in attachments) _attachmentTile(context, f),
          ]),
        ),
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16),
        child: Align(
          alignment: Alignment.centerLeft,
          child: TextButton.icon(
            key: const Key('asset-attach'),
            onPressed: () async {
              final sent = await attachTo(context, ref, AttachTarget.asset(a.uid));
              if (sent == null || !context.mounted) return;
              if (sent.status == CommandStatus.accepted) {
                ref.invalidate(assetAttachmentsProvider(a.uid));
                refreshAsset(ref, a.uid);
              }
              ScaffoldMessenger.of(context).showSnackBar(SnackBar(
                  content: Text(sent.status == CommandStatus.accepted
                      ? '${sent.label.split(' for ').first} added.'
                      : describe(sent))));
            },
            icon: const Icon(Icons.attach_file),
            label: const Text('Attach photo, video, note or place'),
          ),
        ),
      ),
      ]),
      tab('relations', [
      SectionHeader('Connections', trailing: '${a.relations.length}'),
      if (a.relations.isEmpty)
        const ListTile(title: Text('Nothing else is connected to this record.'))
      else ...[
        if (a.outbound.isNotEmpty) _RelationGroup(title: 'Outbound', items: a.outbound, icon: Icons.call_made),
        if (a.inbound.isNotEmpty) _RelationGroup(title: 'Inbound', items: a.inbound, icon: Icons.call_received),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
          child: Align(
            alignment: Alignment.centerLeft,
            child: OutlinedButton.icon(
              key: const Key('asset-graph'),
              onPressed: () => Navigator.of(context).push(MaterialPageRoute(
                  builder: (_) => RelationGraphScreen(rootUid: a.uid, rootName: a.name))),
              icon: const Icon(Icons.hub_outlined),
              label: const Text('View as a graph'),
            ),
          ),
        ),
      ],
      RelatedByMeaning(kind: RecordKind.asset, uid: a.uid),
      ]),
      tab('history', [
      SectionHeader('Previous installations', trailing: '${a.installations.length - current.length}'),
      if (a.installations.length == current.length) const ListTile(title: Text('No earlier installation is recorded.')),
      for (final i in a.installations.where((i) => !current.contains(i))) _installation(context, i),
      const SectionHeader('Activity'),
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16),
        child: Row(children: [
          Expanded(
            child: TextField(
              key: const Key('asset-comment-field'),
              controller: _comment,
              decoration: const InputDecoration(hintText: 'Add a comment…', isDense: true),
              onSubmitted: (_) => _sendComment(),
            ),
          ),
          IconButton(
            key: const Key('asset-comment-send'),
            icon: _sending
                ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                : const Icon(Icons.send),
            onPressed: _sending ? null : _sendComment,
          ),
        ]),
      ),
      if (activity.isEmpty) const ListTile(title: Text('Nothing recorded yet.')),
      for (final e in activity)
        ListTile(
          leading: Icon(e.icon),
          title: Text(e.text, maxLines: 4, overflow: TextOverflow.ellipsis),
          subtitle: Text([e.author, if (e.kind != null) e.kind!, if (e.at != null) formatWhenDate(e.at)].join(' · ')),
        ),
      ]),
    ]);
  }

  Widget _attachmentTile(BuildContext context, AttachmentInfo f) {
    final isImage = (f.mimeType ?? '').startsWith('image/');
    return InkWell(
      key: Key('attachment-${f.uid}'),
      onTap: () => openAttachment(context, ref, f),
      child: Container(
        width: 84,
        height: 84,
        decoration: BoxDecoration(borderRadius: BorderRadius.circular(8), border: Border.all(color: Theme.of(context).dividerColor)),
        clipBehavior: Clip.antiAlias,
        child: isImage
            ? AuthImage(f.uid, width: 84, height: 84)
            : Center(
                child: Padding(
                  padding: const EdgeInsets.all(6),
                  child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                    Icon(iconOf(f.mimeType)),
                    Text(f.filename, maxLines: 2, overflow: TextOverflow.ellipsis, style: Theme.of(context).textTheme.bodySmall, textAlign: TextAlign.center),
                  ]),
                ),
              ),
      ),
    );
  }

  Widget _installation(BuildContext context, InstallationInfo i) {
    final other = a.isPosition ? i.asset : i.position;
    final when = [
      if (i.from?.nominal != null) 'since ${formatWhenDate(i.from!.nominal)}',
      if (i.until?.nominal != null) 'until ${formatWhenDate(i.until!.nominal)}',
    ].join(' ');
    return ListTile(
      leading: Icon(a.isPosition ? Icons.memory : Icons.place_outlined),
      title: Text(other?.label ?? 'Unknown'),
      subtitle: Text([
        i.temporalState,
        if (i.status != 'Confirmed') i.status,
        if (i.certainty == 'possible') 'uncertain dates',
        if (when.isNotEmpty) when,
      ].join(' · ')),
      onTap: other?.uid == null ? null : () => context.push('/asset/${other!.uid}'),
    );
  }
}

/// A reference attribute's stored uid, shown by the name of what it points at and tappable to open it —
/// not the bare uid a reference is stored as (flutter-app-design §5.4, mirroring the web's attribute
/// view, which resolves a reference the same way).
class _ReferenceValue extends ConsumerWidget {
  const _ReferenceValue(this.uid);

  final String uid;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final brief = ref.watch(assetBriefProvider(uid));
    return brief.when(
      loading: () => Text(uid, style: Theme.of(context).textTheme.bodySmall),
      error: (_, _) => SelectableText(uid),
      data: (b) => b == null
          ? SelectableText(uid)
          : InkWell(
              onTap: () => context.push('/asset/${b.uid}'),
              child: Text(b.label, style: TextStyle(color: Theme.of(context).colorScheme.primary, decoration: TextDecoration.underline)),
            ),
    );
  }
}

class _Activity {
  const _Activity({required this.at, required this.icon, required this.author, required this.text, this.kind});
  final DateTime? at;
  final IconData icon;
  final String author;
  final String text;
  final String? kind;
}

class _RelationGroup extends StatelessWidget {
  const _RelationGroup({required this.title, required this.items, required this.icon});

  final String title;
  final List<RelationItem> items;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    final byRelation = <String, List<RelationItem>>{};
    for (final r in items) {
      byRelation.putIfAbsent(r.relation, () => []).add(r);
    }
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(title, style: Theme.of(context).textTheme.labelLarge),
        for (final entry in byRelation.entries) ...[
          Padding(
            padding: const EdgeInsets.only(top: 4, bottom: 2),
            child: Text(entry.key.replaceAll('_', ' '), style: Theme.of(context).textTheme.bodySmall?.copyWith(color: Theme.of(context).colorScheme.outline)),
          ),
          for (final r in entry.value)
            ListTile(
              dense: true,
              contentPadding: EdgeInsets.zero,
              leading: Icon(icon, size: 18),
              title: Text(r.name),
              subtitle: Text(r.type),
              onTap: () => context.push('/asset/${r.uid}'),
            ),
        ],
      ]),
    );
  }
}


/// What a scan finds this record by — its QR code, serial, barcode… — and putting another on it: typed, or
/// read from the label in front of you.
class _Labels extends ConsumerWidget {
  const _Labels({required this.asset});

  final AssetDetail asset;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final labels = ref.watch(assetLabelsProvider(asset.uid)).value ?? const <AssetLabelInfo>[];
    final kinds = AssetLabelInfo.kinds.keys.toList();
    final sorted = [...labels]..sort((x, y) {
        int rank(String t) => kinds.contains(t) ? kinds.indexOf(t) : kinds.length;
        return rank(x.type).compareTo(rank(y.type));
      });
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      SectionHeader('Labels', trailing: '${labels.length}'),
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16),
        child: Wrap(spacing: 8, runSpacing: 4, children: [
          for (final l in sorted)
            InputChip(
              key: Key('label-${l.uid}'),
              avatar: Icon(l.type == 'qrcode' ? Icons.qr_code_2 : Icons.label_outline, size: 18),
              label: Text('${l.kindLabel}: ${l.value}'),
              onDeleted: () => _remove(context, ref, l),
            ),
          ActionChip(
            key: const Key('label-add'),
            avatar: const Icon(Icons.add, size: 18),
            label: const Text('Add label'),
            onPressed: () => _add(context, ref),
          ),
        ]),
      ),
    ]);
  }

  Future<void> _remove(BuildContext context, WidgetRef ref, AssetLabelInfo l) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: const Text('Remove this label?'),
        content: Text('${l.kindLabel} ${l.value} will no longer find ${asset.name}.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialog, false), child: const Text('Keep')),
          FilledButton(key: const Key('label-remove-confirm'), onPressed: () => Navigator.pop(dialog, true),
              child: const Text('Remove')),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await ref.read(assetRepositoryProvider).removeLabel(asset.uid, l.uid);
    } on Problem catch (p) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(p.message)));
    }
    refreshAsset(ref, asset.uid);
  }

  Future<void> _add(BuildContext context, WidgetRef ref) async {
    final added = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => _AddLabelSheet(assetUid: asset.uid),
    );
    if (added == true) refreshAsset(ref, asset.uid);
  }
}

class _AddLabelSheet extends ConsumerStatefulWidget {
  const _AddLabelSheet({required this.assetUid});

  final String assetUid;

  @override
  ConsumerState<_AddLabelSheet> createState() => _AddLabelSheetState();
}

class _AddLabelSheetState extends ConsumerState<_AddLabelSheet> {
  final _value = TextEditingController();
  String _type = 'qrcode';
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _value.dispose();
    super.dispose();
  }

  Future<void> _scan() async {
    final path = await context.push<String>('/scan?pick=1');
    if (path == null || !mounted) return;
    // What the scanner read: a label's value as printed, or a link to a record in ARGUS, kept whole.
    final value = path.startsWith('/lookup/') ? Uri.decodeComponent(path.substring('/lookup/'.length)) : path;
    setState(() => _value.text = value);
  }

  Future<void> _save() async {
    final value = _value.text.trim();
    if (value.isEmpty) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await ref.read(assetRepositoryProvider).addLabel(widget.assetUid, const Uuid().v4(), _type, value);
      if (mounted) Navigator.pop(context, true);
    } on Problem catch (p) {
      if (mounted) setState(() => _error = p.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => Padding(
        padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.of(context).viewInsets.bottom),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('Add a label', style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
            key: const Key('label-type'),
            initialValue: _type,
            decoration: const InputDecoration(labelText: 'Kind', border: OutlineInputBorder()),
            items: [
              for (final e in AssetLabelInfo.kinds.entries) DropdownMenuItem(value: e.key, child: Text(e.value)),
            ],
            onChanged: (v) => setState(() => _type = v ?? _type),
          ),
          const SizedBox(height: 12),
          TextField(
            key: const Key('label-value'),
            controller: _value,
            decoration: InputDecoration(
              labelText: 'Value',
              border: const OutlineInputBorder(),
              errorText: _error,
              suffixIcon: Row(mainAxisSize: MainAxisSize.min, children: [
                // Printed text (a serial, an inventory number) read from a photo, on the phone, to check.
                PhotoTextButton(key: const Key('label-ocr'), controller: _value, onInserted: () => setState(() {})),
                IconButton(
                  key: const Key('label-scan'),
                  tooltip: 'Read it from the label',
                  icon: const Icon(Icons.qr_code_scanner),
                  onPressed: _scan,
                ),
              ]),
            ),
            onSubmitted: (_) => _save(),
          ),
          const SizedBox(height: 16),
          FilledButton(
            key: const Key('label-save'),
            onPressed: _saving ? null : _save,
            child: Text(_saving ? 'Saving…' : 'Add label'),
          ),
        ]),
      );
}
