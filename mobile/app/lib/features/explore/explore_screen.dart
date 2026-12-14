import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/providers.dart';
import '../assets/asset_list_screen.dart';
import '../places/map_screen.dart';
import '../places/nearby_screen.dart';
import '../shell/section_header.dart';

/// Explore: the infrastructure as an inventory (the asset catalogue) or in space (the map, what is near the phone)
/// — the map and Nearby only where the workspace has locations. Floor plans open from places on the map and from
/// a record's location. [mode] (assets, map, nearby) and [inside] come from a link (/explore?mode=map,
/// /assets?inside=…).
class ExploreScreen extends ConsumerWidget {
  const ExploreScreen({super.key, this.mode, this.inside, this.insideName, this.link});

  final String? mode;
  final String? inside;
  final String? insideName;
  final String? link;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final features = ref.watch(workspaceFeaturesProvider).value;
    final hasMap = features == null || features.contains('map');
    return FieldSessionBoundary(
      child: FieldSectionView(
        title: 'Explore',
        selected: mode == null ? null : 'explore-$mode',
        link: link,
        tabs: [
          FieldSectionTab(
              id: 'explore-assets', label: 'Assets', child: AssetListScreen(inside: inside, insideName: insideName)),
          if (hasMap) ...[
            const FieldSectionTab(id: 'explore-map', label: 'Map', child: MapScreen()),
            const FieldSectionTab(id: 'explore-nearby', label: 'Nearby', child: NearbyScreen()),
          ],
        ],
      ),
    );
  }
}
