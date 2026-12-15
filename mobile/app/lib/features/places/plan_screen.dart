import 'dart:math' as math;
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:go_router/go_router.dart';

import '../../app/providers.dart';
import '../../core/problem.dart';
import '../../domain/models.dart';
import '../../widgets/common.dart';
import 'compass.dart';

/// A floor plan: zoomed and moved with two fingers, the records placed on it as pins (also those placed on the plans
/// of its rooms; racks as squares); a tap on a pin says what it is and opens it. Opened from a record ([assetUid]),
/// the view starts on it and its pin is red and named — or, with no point of its own, its rack's or its room's —
/// and a tap elsewhere places the record there (asked first) — indoors, where GPS is weak,
/// this is how a unit is put where it is. A plan placed on the map gives the record its position too, and has a
/// north: a dial shows it, and the way the phone faces by its compass; "Turn with me" turns the plan so the way
/// the phone faces is up.
class PlanScreen extends ConsumerStatefulWidget {
  const PlanScreen({super.key, required this.planUid, this.assetUid, this.pick = false});

  final String planUid;
  final String? assetUid;

  /// Choosing a point for something not recorded yet (a rack being surveyed): a tap, confirmed, returns the point.
  final bool pick;

  @override
  ConsumerState<PlanScreen> createState() => _PlanScreenState();
}

class _PlanScreenState extends ConsumerState<PlanScreen> {
  final _view = TransformationController();
  bool _fitted = false;
  bool _saving = false;
  bool _turn = false;
  Stream<Heading?>? _heading;
  String? _headingFor;

  /// The compass, once per plan placed on the map (its centre gives the declination).
  Stream<Heading?>? _headingOf(PlanInfo plan) {
    if (plan.northDeg == null) return null;
    if (_headingFor != plan.ref.uid) {
      _headingFor = plan.ref.uid;
      _heading = ref.read(headingSourceProvider)(lat: plan.centreLat, lon: plan.centreLon).asBroadcastStream();
    }
    return _heading;
  }

  @override
  void dispose() {
    _view.dispose();
    super.dispose();
  }

  Future<void> _tapped(PlanInfo plan, Offset at) async {
    if (widget.pick) {
      final ok = await showDialog<bool>(
        context: context,
        builder: (d) => AlertDialog(
          title: const Text('Is it here?'),
          content: Text('On ${plan.ref.name}, at ${at.dx.round()}, ${at.dy.round()}. Confirm only what you see on site.'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('Cancel')),
            FilledButton(key: const Key('plan-pick-confirm'), onPressed: () => Navigator.pop(d, true),
                child: const Text('Yes, here')),
          ],
        ),
      );
      if (ok == true && mounted) Navigator.of(context).pop(Offset(double.parse(at.dx.toStringAsFixed(1)), double.parse(at.dy.toStringAsFixed(1))));
      return;
    }
    final asset = widget.assetUid;
    if (asset == null || _saving) return;
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('Place it here?'),
        content: Text(plan.onMap
            ? 'On ${plan.ref.name}, at ${at.dx.round()}, ${at.dy.round()}. The plan is placed on the map: this gives it its '
                'position too.'
            : 'On ${plan.ref.name}, at ${at.dx.round()}, ${at.dy.round()}.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('Cancel')),
          FilledButton(key: const Key('plan-place-confirm'), onPressed: () => Navigator.pop(d, true), child: const Text('Place it')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() => _saving = true);
    final messenger = ScaffoldMessenger.of(context);
    try {
      final now = await ref.read(indoorProvider(asset).future).catchError((_) => const IndoorInfo());
      await ref.read(locationRepositoryProvider).placeOnPlan(asset,
          planUid: plan.ref.uid, x: double.parse(at.dx.toStringAsFixed(1)), y: double.parse(at.dy.toStringAsFixed(1)),
          placeUid: now.placeUid);
      ref.invalidate(planInfoProvider(widget.planUid));
      ref.invalidate(indoorProvider(asset));
      ref.invalidate(assetLocationProvider(asset));
      messenger.showSnackBar(const SnackBar(content: Text('Placed on the plan.')));
    } on Problem catch (p) {
      messenger.showSnackBar(SnackBar(content: Text(p.message)));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  /// Where the record looked for is shown: its own pin, else its rack's, else the nearest place it is in that has
  /// one (its room, the hall); with what it is shown at, when not its own.
  ({PlanPin pin, String? via})? _target(PlanInfo plan) {
    final asset = widget.assetUid;
    if (asset == null) return null;
    PlanPin? on(String? uid) => uid == null ? null : plan.placed.where((p) => p.uid == uid).firstOrNull;
    final own = on(asset);
    if (own != null) return (pin: own, via: null);
    final rack = on(plan.rackOf[asset]);
    if (rack != null) return (pin: rack, via: 'its rack ${rack.name}');
    final inside = ref.watch(indoorProvider(asset)).value;
    for (final uid in [?inside?.placeUid, ...?inside?.chainUids]) {
      final p = on(uid);
      if (p != null) return (pin: p, via: p.name);
    }
    return null;
  }

  Future<void> _about(PlanPin p) => showModalBottomSheet<void>(
        context: context,
        showDragHandle: true,
        builder: (sheet) => SafeArea(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
          ListTile(
            key: Key('plan-pin-about-${p.uid}'),
            leading: Icon(p.rack ? Icons.dns_outlined : Icons.place_outlined),
            title: Text(p.name.isEmpty ? (p.key ?? '') : p.name),
            subtitle: Text([p.type, if (p.onPlan != null) 'placed on the plan ${p.onPlan}'].where((t) => t.isNotEmpty)
                .join(' · ')),
            trailing: const Icon(Icons.chevron_right),
            onTap: () {
              Navigator.pop(sheet);
              context.push('/asset/${p.uid}');
            },
          ),
          if (p.rack)
            ListTile(
              key: Key('plan-pin-rack-${p.uid}'),
              leading: const Icon(Icons.view_agenda_outlined),
              title: const Text('Open the rack'),
              subtitle: const Text('Its units, front and rear'),
              onTap: () {
                Navigator.pop(sheet);
                context.push('/rack/${p.uid}');
              },
            ),
          ]),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final info = ref.watch(planInfoProvider(widget.planUid));
    final image = ref.watch(planImageProvider(widget.planUid));
    final plan = info.value;
    return Scaffold(
      appBar: AppBar(title: Text(plan?.ref.name ?? 'Plan'), actions: [
        if (plan != null && !widget.pick)
          IconButton(
            key: const Key('plan-3d'),
            tooltip: 'In 3D',
            icon: const Icon(Icons.view_in_ar_outlined),
            onPressed: () {
              final t = _target(plan);
              context.push(Uri(path: '/plan/${widget.planUid}/3d', queryParameters: {
                'focus': ?widget.assetUid,
                if (t != null && t.pin.uid != widget.assetUid) 'in': t.pin.uid,
              }).toString());
            },
          ),
      ]),
      body: info.hasError || image.hasError
          ? ProblemView(info.error ?? image.error!, onRetry: () {
              ref.invalidate(planInfoProvider(widget.planUid));
              ref.invalidate(planImageProvider(widget.planUid));
            })
          : plan == null || image.value == null
              ? const Center(child: CircularProgressIndicator())
              : Column(children: [
                  ListTile(
                    dense: true,
                    title: Text([plan.placeName, plan.levelName].whereType<String>().join(' · ')),
                    subtitle: Text((widget.pick
                            ? 'Tap where it stands.'
                            : widget.assetUid == null
                                ? '${plan.placed.length} on it. Tap a pin to see what it is.'
                                : switch (_target(plan)) {
                                    (via: null, pin: _) => 'It is the red pin. Tap elsewhere to move it there.',
                                    (via: final String via, pin: _) =>
                                      'Shown at $via, in red: it has no point of its own. Tap where it is to place it.',
                                    null => 'It is not on this plan yet: tap where it is to place it there.',
                                  }) +
                        (plan.onMap ? '' : ' Not placed on the map: it has no north.')),
                  ),
                  if (_saving) const LinearProgressIndicator(),
                  Expanded(
                    child: StreamBuilder<Heading?>(
                      stream: _headingOf(plan),
                      builder: (context, compass) {
                        final north = plan.northDeg;
                        final heading = compass.data;
                        // Turned with the phone: the way it faces (north on the plan + its heading) is up.
                        final turned = _turn && north != null && heading != null ? north + heading.trueDeg : 0.0;
                        return Stack(children: [
                          Positioned.fill(
                            child: Transform.rotate(
                              key: const Key('plan-turned'),
                              angle: -turned * math.pi / 180,
                              child: _planView(plan, image.value!),
                            ),
                          ),
                          if (north != null)
                            Positioned(
                                top: 8, right: 8,
                                child: PlanCompass(northDeg: north, heading: heading, turnedDeg: turned)),
                          if (north != null)
                            Positioned(
                              left: 8, right: 8, bottom: 8,
                              child: Row(children: [
                                Expanded(
                                  child: heading == null
                                      ? const SizedBox()
                                      : _Note(key: const Key('plan-compass-note'), heading.poor
                                          ? 'The compass is unsure: wave the phone in a figure of eight. Near magnets, '
                                              'power supplies and steel it can be off by a lot.'
                                          : 'Compass ±${heading.accuracyDeg!.round()}°'),
                                ),
                                if (heading != null)
                                  FilterChip(
                                    key: const Key('plan-turn'),
                                    label: const Text('Turn with me'),
                                    selected: _turn,
                                    onSelected: (v) => setState(() => _turn = v),
                                  ),
                              ]),
                            ),
                        ]);
                      },
                    ),
                  ),
                ]),
    );
  }

  Widget _planView(PlanInfo plan, Uint8List picture) {
    return LayoutBuilder(builder: (context, box) {
                      final w = plan.ref.width, h = plan.ref.height;
                      final target = _target(plan);
                      final waiting = widget.assetUid != null && target == null &&
                          ref.watch(indoorProvider(widget.assetUid!)).isLoading;
                      if (!_fitted && box.maxWidth > 0 && !waiting) {
                        final fit = (box.maxWidth / w) < (box.maxHeight / h) ? box.maxWidth / w : box.maxHeight / h;
                        if (target == null) {
                          _view.value = Matrix4.identity()..scaleByDouble(fit, fit, 1, 1);
                        } else {
                          // Opened for a record: closer, with it in the middle.
                          final k = fit * 2.5;
                          _view.value = Matrix4.identity()
                            ..translateByDouble(box.maxWidth / 2 - target.pin.x * k, box.maxHeight / 2 - target.pin.y * k, 0, 1)
                            ..scaleByDouble(k, k, 1, 1);
                        }
                        _fitted = true;
                      }
                      final zoom = _view.value.getMaxScaleOnAxis().clamp(0.01, 100);
                      final pinSize = 18.0 / zoom;
                      return InteractiveViewer(
                        key: const Key('plan-view'),
                        transformationController: _view,
                        constrained: false,
                        minScale: 0.01,
                        maxScale: 20,
                        boundaryMargin: const EdgeInsets.all(200),
                        onInteractionUpdate: (_) => setState(() {}),
                        child: GestureDetector(
                          key: const Key('plan-surface'),
                          onTapUp: (d) => _tapped(plan, d.localPosition),
                          child: SizedBox(
                            width: w,
                            height: h,
                            child: Stack(children: [
                              Positioned.fill(
                                  child: plan.mime == 'image/svg+xml'
                                      ? SvgPicture.memory(picture, fit: BoxFit.fill)
                                      : Image.memory(picture, fit: BoxFit.fill, gaplessPlayback: true)),
                              for (final p in plan.placed)
                                if (p.uid != target?.pin.uid)
                                  Positioned(
                                    key: Key('plan-pin-${p.uid}'),
                                    left: p.x - pinSize / 2,
                                    top: p.y - pinSize / 2,
                                    width: pinSize,
                                    height: pinSize,
                                    child: GestureDetector(
                                      onTap: () => _about(p),
                                      child: DecoratedBox(
                                        decoration: BoxDecoration(
                                            color: p.onPlan != null ? const Color(0xFF60A5FA) : const Color(0xFF2563EB),
                                            shape: p.rack ? BoxShape.rectangle : BoxShape.circle,
                                            border: Border.all(color: Colors.white, width: pinSize / 8)),
                                      ),
                                    ),
                                  ),
                              // The record looked for, on top: bigger, red, named.
                              if (target != null) ...[
                                Positioned(
                                  key: Key('plan-pin-${target.pin.uid}'),
                                  left: target.pin.x - pinSize,
                                  top: target.pin.y - pinSize,
                                  width: pinSize * 2,
                                  height: pinSize * 2,
                                  child: GestureDetector(
                                    onTap: () => _about(target.pin),
                                    child: DecoratedBox(
                                      key: const Key('plan-target'),
                                      decoration: BoxDecoration(
                                          color: Colors.red,
                                          shape: target.pin.rack ? BoxShape.rectangle : BoxShape.circle,
                                          border: Border.all(color: Colors.white, width: pinSize / 5),
                                          boxShadow: [BoxShadow(color: Colors.red.withValues(alpha: 0.45),
                                              blurRadius: pinSize, spreadRadius: pinSize / 2)]),
                                    ),
                                  ),
                                ),
                                Positioned(
                                  left: target.pin.x + pinSize * 1.2,
                                  top: target.pin.y - pinSize * 0.7,
                                  child: Transform.scale(
                                    scale: 1 / zoom,
                                    alignment: Alignment.topLeft,
                                    child: Container(
                                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                      decoration: BoxDecoration(color: Colors.red, borderRadius: BorderRadius.circular(4)),
                                      child: Text(target.pin.name,
                                          key: const Key('plan-target-label'),
                                          style: const TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w600)),
                                    ),
                                  ),
                                ),
                              ],
                            ]),
                          ),
                        ),
                      );
                    });
  }
}

class _Note extends StatelessWidget {
  const _Note(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
        decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.9), borderRadius: BorderRadius.circular(6)),
        child: Text(text, style: Theme.of(context).textTheme.bodySmall),
      );
}
