import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/providers.dart';
import '../../domain/models.dart';
import '../../widgets/common.dart';
import '../activities/activities_screen.dart';
import '../shell/section_header.dart' show goToMode;

/// The workspace at a glance — the web's cockpit, from the same overview: the counts that need attention, the
/// workspace's activities needing it, the equipment tickets pile up on, the documents due for review or approval,
/// open tickets by state, and recent activity. A section the person may not read is absent. Opened from Home and
/// from the menu; Home itself keeps to the person's own work.
class WorkspaceOverviewScreen extends ConsumerWidget {
  const WorkspaceOverviewScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final r = ref.watch(cockpitProvider);
    final c = r.value;
    final review = c == null
        ? const <CockpitItem>[]
        : [...c.reviewOverdue, ...c.awaitingReview.where((d) => !c.reviewOverdue.any((o) => o.uid == d.uid))];
    return Scaffold(
      appBar: AppBar(title: const Text('Workspace overview')),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(cockpitProvider);
          ref.invalidate(cockpitActivitiesProvider);
        },
        child: ListView(key: const Key('home-cockpit'), padding: const EdgeInsets.only(bottom: 32), children: [
          if (r.isLoading && c == null) const LinearProgressIndicator(),
          if (r.hasError && c == null) ProblemView(r.error!, onRetry: () => ref.invalidate(cockpitProvider)),
          if (c != null) ...[
            _Kpis(c),
            const _CockpitActivities(),
            if (c.openTickets != null) ...[
              const SectionHeader('Equipment needing attention'),
              if (c.hotspots.isEmpty) const EmptyLine('No equipment has open tickets.'),
              for (final a in c.hotspots) CockpitTile(a),
            ],
            if (c.inReview != null) ...[
              SectionHeader('Knowledge health',
                  trailing: (c.notLinked ?? 0) > 0 ? '${c.notLinked} not linked to equipment' : null),
              if (review.isEmpty) const EmptyLine('No document is overdue for review or waiting for approval.'),
              for (final d in review.take(8))
                CockpitTile(d, warning: c.reviewOverdue.contains(d) ? 'review overdue' : 'waiting for approval'),
            ],
            if (c.openTickets != null) ...[
              const SectionHeader('Open tickets by state'),
              if (c.byState.isEmpty) const EmptyLine('No open tickets.'),
              _ByState(c.byState),
            ],
            const SectionHeader('Recent activity'),
            if (c.recent.isEmpty) const EmptyLine('Nothing yet.'),
            for (final x in c.recent) CockpitTile(x, showWhen: true),
          ],
        ]),
      ),
    );
  }
}

/// The workspace's activities needing attention — under way, overdue, planned today — as on the web's cockpit.
/// Nothing shows if they cannot be read (offline, or a server without activities).
class _CockpitActivities extends ConsumerWidget {
  const _CockpitActivities();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final page = ref.watch(cockpitActivitiesProvider).value;
    if (page == null) return const SizedBox.shrink();
    final c = page.counts;
    return Column(key: const Key('cockpit-activities'), crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      const SectionHeader('Activities'),
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16),
        child: Text('${c['in_progress'] ?? 0} under way · ${c['overdue'] ?? 0} overdue · ${c['today'] ?? 0} today'
            ' · ${c['done_today'] ?? 0} done today', style: Theme.of(context).textTheme.bodySmall),
      ),
      if (page.items.isEmpty) const EmptyLine('Nothing under way, overdue or planned for today.'),
      for (final a in page.items) ActivityTile(activity: a, onChanged: () => ref.invalidate(cockpitActivitiesProvider)),
      if (page.total > page.items.length)
        TextButton(onPressed: () => goToMode(context, '/activities'), child: Text('${page.total - page.items.length} more')),
    ]);
  }
}

/// The counts at the top of the web's cockpit, each leading to where the work is.
class _Kpis extends StatelessWidget {
  const _Kpis(this.c);

  final Cockpit c;

  @override
  Widget build(BuildContext context) {
    final error = Theme.of(context).colorScheme.error;
    final tiles = [
      if (c.openTickets != null) ...[
        _Kpi(key: const Key('cockpit-open-tickets'), label: 'Open tickets', value: c.openTickets!,
            hint: c.totalTickets == null ? null : '${c.totalTickets} in total', to: '/tickets'),
        _Kpi(label: 'Unassigned', value: c.unassigned ?? 0, hint: 'nobody on it', to: '/tickets',
            alert: (c.unassigned ?? 0) > 0 ? error : null),
        _Kpi(label: 'No equipment', value: c.withoutAsset ?? 0, hint: 'open, no asset', to: '/tickets',
            alert: (c.withoutAsset ?? 0) > 0 ? Colors.amber.shade800 : null),
      ],
      if (c.inReview != null) ...[
        _Kpi(label: 'Awaiting approval', value: c.inReview!, hint: 'revisions in review', to: '/documents?status=in_review'),
        _Kpi(label: 'Reviews overdue', value: c.reviewOverdue.length, hint: 'past review date', to: '/documents?status=overdue',
            alert: c.reviewOverdue.isNotEmpty ? error : null),
      ],
      if (c.assets != null) _Kpi(label: 'Assets', value: c.assets!, hint: 'in this workspace'),
    ];
    if (tiles.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
      child: LayoutBuilder(builder: (context, box) {
        final columns = box.maxWidth >= 560 ? 6 : 3;
        final width = (box.maxWidth - 8 * (columns - 1)) / columns;
        return Wrap(spacing: 8, runSpacing: 8, children: [
          for (final t in tiles) SizedBox(width: width, child: t),
        ]);
      }),
    );
  }
}

class _Kpi extends StatelessWidget {
  const _Kpi({super.key, required this.label, required this.value, this.hint, this.to, this.alert});

  final String label;
  final int value;
  final String? hint;
  final String? to;
  final Color? alert;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      margin: EdgeInsets.zero,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: to == null ? null : () => goToMode(context, to!),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(10, 8, 10, 8),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: theme.textTheme.labelSmall),
            Text('$value', style: theme.textTheme.headlineSmall?.copyWith(color: alert)),
            if (hint != null)
              Text(hint!, maxLines: 1, overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.outline)),
          ]),
        ),
      ),
    );
  }
}

/// Open tickets per state, largest first, each with a bar of its share.
class _ByState extends StatelessWidget {
  const _ByState(this.byState);

  final Map<String, int> byState;

  @override
  Widget build(BuildContext context) {
    final entries = byState.entries.where((e) => e.value > 0).toList()..sort((a, b) => b.value.compareTo(a.value));
    final total = entries.fold<int>(0, (n, e) => n + e.value);
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16),
      child: Column(key: const Key('cockpit-by-state'), children: [
        for (final e in entries)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 4),
            child: Row(children: [
              SizedBox(width: 110, child: Text(e.key.replaceAll('_', ' '), overflow: TextOverflow.ellipsis)),
              Expanded(child: LinearProgressIndicator(value: e.value / total, minHeight: 6,
                  borderRadius: BorderRadius.circular(3))),
              SizedBox(width: 40, child: Text('${e.value}', textAlign: TextAlign.right)),
            ]),
          ),
      ]),
    );
  }
}

class EmptyLine extends StatelessWidget {
  const EmptyLine(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
        child: Text(text, style: TextStyle(color: Theme.of(context).colorScheme.outline)),
      );
}

/// A record in a cockpit list: a ticket, a document or equipment, opening it.
class CockpitTile extends ConsumerWidget {
  const CockpitTile(this.item, {super.key, this.warning, this.showWhen = false});

  final CockpitItem item;
  final String? warning;
  final bool showWhen;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    final icon = switch (item.kind) {
      RecordKind.ticket => Icons.confirmation_number_outlined,
      RecordKind.document => Icons.description_outlined,
      _ => Icons.memory,
    };
    return ListTile(
      key: Key('cockpit-${item.kind.name}-${item.uid}'),
      dense: true,
      leading: Icon(icon, color: warning != null ? theme.colorScheme.error : null),
      title: Text(item.label, maxLines: 1, overflow: TextOverflow.ellipsis),
      subtitle: Text([
        ?warning,
        keyed(ref.watch(showKeysProvider), item.key, [item.sub]),
      ].where((e) => e.isNotEmpty).join(' · ')),
      trailing: item.count != null
          ? Badge(label: Text('${item.count}'))
          : showWhen && item.at != null
              ? Text(_ago(item.at!), style: theme.textTheme.bodySmall)
              : null,
      onTap: () => context.push(item.path),
    );
  }
}

String _ago(DateTime at) {
  final d = DateTime.now().difference(at);
  if (d.inMinutes < 1) return 'now';
  if (d.inHours < 1) return '${d.inMinutes} min';
  if (d.inDays < 1) return '${d.inHours} h';
  if (d.inDays < 30) return '${d.inDays} d';
  return formatWhenDate(at);
}

