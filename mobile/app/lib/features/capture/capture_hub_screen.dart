import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../widgets/common.dart';

/// Entry points to existing capture workflows. Opening this page does not start
/// the camera or microphone, submit a proposal, or change a record.
class CaptureHubScreen extends StatelessWidget {
  const CaptureHubScreen({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Capture and acquire')),
        body: ListView(
          key: const Key('capture-hub'),
          padding: const EdgeInsets.only(bottom: 24),
          children: [
            const SectionHeader('Identify'),
            _option(context, 'acquire-scan', Icons.qr_code_scanner, 'Scan a label',
                'QR, barcode, printed serial or an identifier you type', '/scan'),
            const SectionHeader('Record equipment'),
            _option(context, 'acquire-register', Icons.add_a_photo_outlined, 'Register equipment',
                'Photograph the nameplate and review the proposed values', '/register?photo=1'),
            _option(context, 'acquire-survey', Icons.dns_outlined, 'Survey a rack',
                'Photograph its units, identify them and review the survey', '/census'),
            const SectionHeader('Record work and knowledge'),
            _option(context, 'acquire-voice', Icons.mic_none, 'Capture by voice',
                'Describe a fault or work done, then review what will be saved', '/capture'),
            _option(context, 'acquire-document', Icons.description_outlined, 'Dictate a document',
                'Review the draft before saving it', '/documents/reshape?dictate=1'),
          ],
        ),
      );

  Widget _option(BuildContext context, String key, IconData icon, String title, String subtitle, String route) =>
      ListTile(
        key: Key(key),
        minVerticalPadding: 16,
        leading: Icon(icon),
        title: Text(title),
        subtitle: Text(subtitle),
        trailing: const Icon(Icons.chevron_right),
        onTap: () => context.push(route),
      );
}
