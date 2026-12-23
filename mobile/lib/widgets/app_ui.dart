// Shared building blocks for the C2 style (docs/UI_GUIDE.md §6).
import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import '../theme/motion.dart';

/// Card: surface + 1px border + radius 24 + card shadow.
class AppCard extends StatelessWidget {
  const AppCard({super.key, required this.child, this.padding = const EdgeInsets.all(16), this.onTap, this.appear = true});

  final Widget child;
  final EdgeInsetsGeometry padding;
  final VoidCallback? onTap;

  /// Fade and lift in the first time the card is built (e.g. when data finishes loading).
  final bool appear;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final card = Container(
      decoration: BoxDecoration(
        color: t.surface,
        borderRadius: AppRadius.card,
        border: Border.all(color: t.border, width: t.borderWidth),
        boxShadow: t.shadow,
      ),
      clipBehavior: Clip.antiAlias,
      child: Material(
        type: MaterialType.transparency,
        child: InkWell(
          onTap: onTap,
          child: Padding(padding: padding, child: child),
        ),
      ),
    );
    return appear ? Appear(child: card) : card;
  }
}

const thaiMonthsShort = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

/// "2026-09-27" -> "27 ก.ย."
String shortThaiDate(String iso) {
  final d = DateTime.tryParse(iso);
  return d == null ? iso : '${d.day} ${thaiMonthsShort[d.month - 1]}';
}

/// 12345.6 -> "12,346"
String formatBaht(double v) {
  final s = v.round().toString();
  final neg = s.startsWith('-');
  final digits = neg ? s.substring(1) : s;
  final b = StringBuffer(neg ? '-' : '');
  for (var i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 == 0) b.write(',');
    b.write(digits[i]);
  }
  return b.toString();
}

/// Grow-table stages. `harvesting` is shown with the ready colour: the table is still in use.
enum CycleStage { nursery, bushed, ready, empty }

CycleStage stageOf(String status) {
  switch (status) {
    case 'nursery':
      return CycleStage.nursery;
    case 'bushed':
      return CycleStage.bushed;
    case 'ready_to_harvest':
    case 'harvesting':
      return CycleStage.ready;
    default:
      return CycleStage.empty;
  }
}

/// Stage of each table that has an active cycle: the most advanced one wins
/// (a table can hold more than one crop). Tables missing from the map are empty.
Map<int, CycleStage> stagesByTable(Iterable<({int tableId, String status})> cycles) {
  final byTable = <int, CycleStage>{};
  for (final c in cycles) {
    final s = stageOf(c.status);
    if (s == CycleStage.empty) continue;
    final prev = byTable[c.tableId];
    if (prev == null || s.index > prev.index) byTable[c.tableId] = s;
  }
  return byTable;
}

const stageLabels = {
  CycleStage.nursery: 'อนุบาล',
  CycleStage.bushed: 'สร้างพุ่ม',
  CycleStage.ready: 'พร้อมเก็บ',
  CycleStage.empty: 'ว่าง',
};

String cycleStatusLabel(String status) {
  switch (status) {
    case 'nursery':
      return 'อนุบาล';
    case 'bushed':
      return 'สร้างพุ่ม';
    case 'ready_to_harvest':
      return 'พร้อมเก็บเกี่ยว';
    case 'harvesting':
      return 'กำลังเก็บเกี่ยว';
    case 'harvested':
      return 'เก็บเกี่ยวแล้ว';
    default:
      return status;
  }
}

Color stageColor(AppTokens t, CycleStage s) {
  switch (s) {
    case CycleStage.nursery:
      return t.green1;
    case CycleStage.bushed:
      return t.green2;
    case CycleStage.ready:
      return t.accent;
    case CycleStage.empty:
      return t.track;
  }
}

/// Status badge: 12px / 600, radius 10, tinted background, always with text.
class StatusBadge extends StatelessWidget {
  const StatusBadge({super.key, required this.status});

  final String status;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final stage = stageOf(status);
    final bg = stageColor(t, stage);
    final fg = switch (stage) {
      CycleStage.ready => t.onAccent,
      CycleStage.bushed => t.onGreen2,
      CycleStage.nursery => t.primary,
      CycleStage.empty => t.muted,
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(color: bg, borderRadius: const BorderRadius.all(Radius.circular(10))),
      child: Text(
        cycleStatusLabel(status),
        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: fg),
      ),
    );
  }
}

/// Progress ring: track + accent arc, with a screen-reader label.
class ProgressRing extends StatelessWidget {
  const ProgressRing({super.key, required this.value, required this.semanticLabel, this.size = 64, this.child});

  final double value;
  final String semanticLabel;
  final double size;
  final Widget? child;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return Semantics(
      label: semanticLabel,
      excludeSemantics: true,
      child: SizedBox.square(
        dimension: size,
        // Fills from where it was to the new value instead of jumping.
        child: TweenAnimationBuilder<double>(
          tween: Tween(begin: 0, end: value.clamp(0, 1).toDouble()),
          duration: Motion.of(context, Motion.slow),
          curve: Motion.ease,
          builder: (context, v, child) => CustomPaint(painter: _RingPainter(v, t.track, t.accent), child: child),
          child: Center(child: child),
        ),
      ),
    );
  }
}

class _RingPainter extends CustomPainter {
  _RingPainter(this.value, this.track, this.color);

  final double value;
  final Color track, color;

  @override
  void paint(Canvas canvas, Size size) {
    const stroke = 7.0;
    final rect = (Offset.zero & size).deflate(stroke / 2);
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = stroke
      ..strokeCap = StrokeCap.round;
    canvas.drawArc(rect, 0, math.pi * 2, false, paint..color = track);
    if (value > 0) canvas.drawArc(rect, -math.pi / 2, math.pi * 2 * value, false, paint..color = color);
  }

  @override
  bool shouldRepaint(_RingPainter old) => old.value != value || old.color != color || old.track != track;
}

/// Hidden money for the developer role: always "••••", never 0 or blank.
class MaskedAmount extends StatelessWidget {
  const MaskedAmount({super.key, this.style});

  final TextStyle? style;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: 'ซ่อนไว้สำหรับนักพัฒนา',
      excludeSemantics: true,
      child: Text('••••', style: style),
    );
  }
}

/// Encrypted text the developer may not read: lock + shortened token on a track chip.
class MaskedText extends StatelessWidget {
  const MaskedText(this.token, {super.key});

  final String token;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final short = token.length > 12 ? '${token.substring(0, 6)}…${token.substring(token.length - 4)}' : token;
    return Semantics(
      label: 'ข้อมูลถูกปิดไว้สำหรับนักพัฒนา',
      excludeSemantics: true,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        decoration: BoxDecoration(color: t.track, borderRadius: const BorderRadius.all(Radius.circular(8))),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.lock_outline, size: 14, color: t.muted),
            const SizedBox(width: 4),
            Text(
              short,
              style: TextStyle(fontFamily: 'monospace', fontSize: 13, color: t.muted),
            ),
          ],
        ),
      ),
    );
  }
}

/// Error card with one retry button.
class ErrorCard extends StatelessWidget {
  const ErrorCard({super.key, required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: t.warnBg, borderRadius: AppRadius.card),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(Icons.cloud_off_outlined, color: t.warnInk),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  message,
                  style: TextStyle(color: t.warnInk, fontWeight: FontWeight.w500),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          FilledButton(onPressed: onRetry, child: const Text('ลองอีกครั้ง')),
        ],
      ),
    );
  }
}
