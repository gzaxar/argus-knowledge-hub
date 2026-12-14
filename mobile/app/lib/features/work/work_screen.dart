import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/providers.dart';
import '../activities/activities_screen.dart';
import '../tickets/ticket_list_screen.dart';
import '../shell/section_header.dart';

/// Work: activities and tickets, each with its own filters; capturing and reviewing open their own full-screen
/// flows from the tools. [mode] (activities, tickets) comes from a link (/activities, /tickets, /work?mode=…).
class WorkScreen extends ConsumerWidget {
  const WorkScreen({super.key, this.mode, this.link});

  final String? mode;
  final String? link;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final features = ref.watch(workspaceFeaturesProvider).value;
    final hasMap = features == null || features.contains('map');
    return FieldSessionBoundary(
      child: FieldSectionView(
        title: 'Work',
        selected: mode == null ? null : 'work-$mode',
        link: link,
        tabs: const [
          FieldSectionTab(id: 'work-activities', label: 'Activities', child: ActivitiesScreen()),
          FieldSectionTab(id: 'work-tickets', label: 'Tickets', child: TicketListScreen()),
        ],
        tools: [
          PopupMenuButton<String>(
            key: const Key('work-tools'),
            tooltip: 'Capture and review',
            icon: const Icon(Icons.playlist_add_check),
            onSelected: (path) => context.push(path),
            itemBuilder: (_) => [
              const PopupMenuItem(value: '/acquire', key: Key('work-acquire'), child: Text('Capture and acquire')),
              const PopupMenuItem(value: '/capture', key: Key('work-capture'), child: Text('Capture work by voice')),
              const PopupMenuItem(value: '/reviews', key: Key('work-reviews'), child: Text('Review items')),
              if (hasMap)
                const PopupMenuItem(
                    value: '/location-reviews', key: Key('work-location-reviews'), child: Text('Locations to review')),
            ],
          ),
        ],
      ),
    );
  }
}
