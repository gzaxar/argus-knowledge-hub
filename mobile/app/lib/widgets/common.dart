import 'package:flutter/material.dart';

import '../core/problem.dart';

/// A problem, said the same way on every screen (flutter-app-design §3.4): what happened and what
/// the person can do, with a retry when retrying can help.
class ProblemView extends StatelessWidget {
  const ProblemView(this.error, {super.key, this.onRetry});

  final Object error;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    final p = error is Problem ? error as Problem : null;
    final (icon, title, text) = switch (p?.code) {
      ProblemCode.notFound => (
          Icons.search_off,
          'Not found',
          'ARGUS has no record here that you can see. It may not exist, or it may be restricted.'
        ),
      ProblemCode.forbidden => (Icons.lock_outline, 'Not allowed', p!.message),
      ProblemCode.offline => (Icons.cloud_off, 'No connection', p!.message),
      _ => (Icons.error_outline, 'Something went wrong', p?.message ?? error.toString()),
    };
    final retry = onRetry != null && p?.code != ProblemCode.notFound && p?.code != ProblemCode.forbidden;
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Icon(icon, size: 48, color: Theme.of(context).colorScheme.outline),
          const SizedBox(height: 12),
          Text(title, style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          Text(text, textAlign: TextAlign.center),
          if (retry) ...[
            const SizedBox(height: 16),
            FilledButton.tonal(onPressed: onRetry, child: const Text('Try again')),
          ],
        ]),
      ),
    );
  }
}

class SectionHeader extends StatelessWidget {
  const SectionHeader(this.title, {super.key, this.trailing});

  final String title;
  final String? trailing;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(16, 20, 16, 4),
        child: Row(children: [
          Expanded(
            child: Text(title.toUpperCase(),
                style: Theme.of(context).textTheme.labelMedium?.copyWith(
                      letterSpacing: 0.8,
                      color: Theme.of(context).colorScheme.primary,
                    )),
          ),
          if (trailing != null) Text(trailing!, style: Theme.of(context).textTheme.labelMedium),
        ]),
      );
}

/// A strip across the top of a record for things that change how it may be used.
class NoticeBar extends StatelessWidget {
  const NoticeBar({super.key, required this.icon, required this.text, this.severe = false});

  final IconData icon;
  final String text;
  final bool severe;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final bg = severe ? scheme.errorContainer : scheme.secondaryContainer;
    final fg = severe ? scheme.onErrorContainer : scheme.onSecondaryContainer;
    return Container(
      width: double.infinity,
      color: bg,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      child: Row(children: [
        Icon(icon, color: fg),
        const SizedBox(width: 12),
        Expanded(child: Text(text, style: TextStyle(color: fg))),
      ]),
    );
  }
}

class StatusChip extends StatelessWidget {
  const StatusChip(this.label, {super.key, this.tone});

  final String label;
  final Color? tone;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        border: Border.all(color: tone ?? scheme.outline),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Text(label, style: Theme.of(context).textTheme.labelSmall?.copyWith(color: tone ?? scheme.onSurfaceVariant)),
    );
  }
}

String formatWhenDate(DateTime? d) =>
    d == null ? '' : '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';


/// A line naming a record: its key first when keys are shown (Settings → Show keys), then the rest.
String keyed(bool showKeys, String? key, Iterable<Object?> rest) => [
      if (showKeys && key != null && key.isNotEmpty) key,
      ...rest.whereType<Object>().map((e) => e.toString()).where((e) => e.isNotEmpty),
    ].join(' · ');

/// An icon for a record's type, from the words of its name: a rack, a switch, a workstation, a monitor, a room…
/// — what a list is scanned by. Anything else: the generic one.
IconData typeIcon(String type) {
  final t = type.toLowerCase();
  bool has(List<String> words) => words.any(t.contains);
  if (has(['rack', 'cabinet', 'crate'])) return Icons.dns_outlined;
  if (has(['switch', 'router', 'network', 'firewall'])) return Icons.lan_outlined;
  if (has(['workstation', 'console', 'desktop', 'laptop'])) return Icons.computer_outlined;
  if (has(['monitor', 'display', 'screen'])) return Icons.monitor_outlined;
  if (has(['server', 'computing', 'ioc', 'storage', 'node'])) return Icons.storage_outlined;
  if (has(['plc', 'controller'])) return Icons.developer_board_outlined;
  if (has(['converter', 'serial', 'moxa'])) return Icons.settings_ethernet;
  if (has(['camera'])) return Icons.videocam_outlined;
  if (has(['printer'])) return Icons.print_outlined;
  if (has(['pump', 'gauge', 'vacuum', 'valve'])) return Icons.compress;
  if (has(['magnet', 'quadrupole', 'dipole', 'corrector', 'solenoid'])) return Icons.attractions_outlined;
  if (has(['power supply', 'modulator', 'ups'])) return Icons.bolt_outlined;
  if (has(['cable', 'pipe', 'fiber', 'fibre'])) return Icons.cable_outlined;
  if (has(['building'])) return Icons.apartment_outlined;
  if (has(['room', 'area', 'hall', 'location', 'site', 'floor', 'zone'])) return Icons.meeting_room_outlined;
  if (has(['vendor', 'manufacturer', 'supplier'])) return Icons.storefront_outlined;
  if (has(['model'])) return Icons.category_outlined;
  if (has(['software', 'service'])) return Icons.apps_outlined;
  if (has(['sensor', 'detector'])) return Icons.sensors_outlined;
  return Icons.memory;
}
