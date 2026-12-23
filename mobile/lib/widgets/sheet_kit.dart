import 'package:flutter/material.dart';

import '../theme/app_theme.dart';

/// Opens a bottom sheet; the sheet pops `true` after a successful save so the caller can reload.
Future<bool> showAppSheet(BuildContext context, Widget sheet) async =>
    await showModalBottomSheet<bool>(context: context, isScrollControlled: true, useSafeArea: true, builder: (_) => sheet) ?? false;

/// Saving state and the cancel/save row shared by the two forms.
mixin SheetSave<W extends StatefulWidget> on State<W> {
  bool saving = false;
  String? error;

  Future<void> save(Future<void> Function() request) async {
    setState(() {
      saving = true;
      error = null;
    });
    try {
      await request();
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) {
        setState(() {
          saving = false;
          error = e.toString().replaceFirst('Exception: ', '');
        });
      }
    }
  }

  List<Widget> saveRow(BuildContext context, VoidCallback onSave, {String label = 'บันทึก'}) {
    final t = context.tokens;
    return [
      if (error != null) ...[
        const SizedBox(height: 10),
        Text(error!, style: TextStyle(color: t.low, fontWeight: FontWeight.w500)),
      ],
      const SizedBox(height: 16),
      Row(
        children: [
          Expanded(
            child: OutlinedButton(onPressed: saving ? null : () => Navigator.of(context).pop(), child: const Text('ยกเลิก')),
          ),
          const SizedBox(width: 10),
          Expanded(
            flex: 2,
            child: FilledButton(
              onPressed: saving ? null : onSave,
              child: saving
                  ? SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2, color: t.onPrimary))
                  : Text(label),
            ),
          ),
        ],
      ),
    ];
  }
}

class SheetFrame extends StatelessWidget {
  const SheetFrame({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.fromLTRB(16, 12, 16, 16 + MediaQuery.of(context).viewInsets.bottom),
    child: SingleChildScrollView(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Center(
            child: Container(
              width: 40,
              height: 4,
              decoration: BoxDecoration(color: context.tokens.border, borderRadius: AppRadius.pill),
            ),
          ),
          const SizedBox(height: 12),
          ...children,
        ],
      ),
    ),
  );
}
