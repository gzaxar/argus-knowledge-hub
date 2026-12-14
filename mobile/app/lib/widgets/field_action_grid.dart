import 'package:flutter/material.dart';

/// Quick actions sized from the available width and text scale. A narrow or
/// enlarged-text layout becomes a single column without clipping its labels.
class FieldActionGrid extends StatelessWidget {
  const FieldActionGrid({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, box) {
        final textScale = MediaQuery.textScalerOf(context).scale(14) / 14;
        final columns = box.maxWidth >= 640 && textScale <= 1.3
            ? 3
            : box.maxWidth >= 320 && textScale <= 1.5 ? 2 : 1;
        final width = (box.maxWidth - 8 * (columns - 1)) / columns;
        return Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [for (final child in children) SizedBox(width: width, child: child)],
        );
      });
}

class FieldAction extends StatelessWidget {
  const FieldAction({super.key, required this.icon, required this.label, required this.onPressed});

  final IconData icon;
  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => OutlinedButton(
        onPressed: onPressed,
        style: OutlinedButton.styleFrom(
          minimumSize: const Size.fromHeight(56),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
          alignment: Alignment.centerLeft,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        ),
        child: Row(children: [
          Icon(icon),
          const SizedBox(width: 10),
          Expanded(child: Text(label)),
        ]),
      );
}
