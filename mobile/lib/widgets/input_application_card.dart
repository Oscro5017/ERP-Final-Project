import 'package:flutter/material.dart';

import '../models/input_application.dart';
import '../theme/app_theme.dart';
import 'app_ui.dart';

/// One fertilizer/spray record: category chip, date, note and items.
class InputApplicationCard extends StatelessWidget {
  const InputApplicationCard({super.key, required this.application});

  final InputApplication application;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final note = application.note;
    return AppCard(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(color: t.sand, borderRadius: const BorderRadius.all(Radius.circular(10))),
                child: Text(
                  application.category.isEmpty ? 'ปุ๋ย/ยา' : application.category,
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: t.sandInk),
                ),
              ),
              const Spacer(),
              Text(shortThaiDate(application.appliedDate), style: text.bodySmall),
            ],
          ),
          if (note != null && note.isNotEmpty) ...[
            const SizedBox(height: 8),
            application.isMasked ? MaskedText(note) : Text(note, style: text.bodyMedium),
          ],
          if (application.items.isNotEmpty) const SizedBox(height: 6),
          for (final item in application.items)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Row(
                children: [
                  Container(
                    width: 34,
                    height: 34,
                    decoration: BoxDecoration(color: t.sand, borderRadius: AppRadius.tile),
                    child: Icon(Icons.science_outlined, size: 18, color: t.sandInk),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: item.isMasked
                        ? Align(alignment: Alignment.centerLeft, child: MaskedText(item.itemName))
                        : Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(item.itemName, style: text.titleMedium),
                              if (item.sharedTotal != null)
                                Text(
                                  'ใช้ร่วมกับรอบอื่น จากทั้งหมด ${item.sharedTotal}${item.unit.isEmpty ? '' : ' ${item.unit}'}',
                                  style: text.bodySmall,
                                ),
                            ],
                          ),
                  ),
                  const SizedBox(width: 8),
                  // Quantity stays a lock chip while masked: never render ciphertext as a number (UI_GUIDE §7).
                  item.isMasked
                      ? MaskedText(item.quantity)
                      : Text(
                          '${item.quantity}${item.unit.isEmpty ? '' : ' ${item.unit}'}',
                          style: TextStyle(fontFamily: AppFonts.display, fontSize: 16, fontWeight: FontWeight.w600, color: t.ink),
                        ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
