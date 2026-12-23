import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../providers/display_provider.dart';
import '../providers/theme_provider.dart';
import '../theme/app_theme.dart';
import '../theme/display_options.dart';
import 'app_ui.dart';

/// Reading options: ready-made looks to compare with the farm owner, and each setting on its own.
class DisplaySettingsCard extends StatelessWidget {
  const DisplaySettingsCard({super.key});

  @override
  Widget build(BuildContext context) {
    final display = context.watch<DisplayProvider>();
    final theme = context.watch<ThemeProvider>();
    final text = Theme.of(context).textTheme;
    final brightness = Theme.of(context).brightness;
    final o = display.options;

    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('ปรับให้อ่านง่ายขึ้นโดยไม่ต้องเพ่ง ลองเลือกแบบตัวอย่างด้านล่าง ใช้เฉพาะเครื่องนี้', style: text.bodySmall),
          const SizedBox(height: 12),
          for (final preset in displayPresets) ...[
            _PresetTile(
              preset: preset,
              chosen: preset.options == o && (preset.dark == null || preset.dark == (brightness == Brightness.dark)),
              brightness: brightness,
              onTap: () => display.applyPreset(preset, theme),
            ),
            const SizedBox(height: 10),
          ],
          const Divider(height: 24),
          Text('ปรับเองทีละอย่าง', style: text.titleMedium),
          const SizedBox(height: 12),
          _Choice<DisplaySize>(
            label: 'ขนาดตัวอักษร',
            values: DisplaySize.values,
            value: o.size,
            name: (v) => v.label,
            onChanged: (v) => display.set(o.copyWith(size: v)),
          ),
          const SizedBox(height: 14),
          _Choice<DisplayContrast>(
            label: 'ความชัดของสีและเส้นขอบ',
            values: DisplayContrast.values,
            value: o.contrast,
            name: (v) => v.label,
            onChanged: (v) => display.set(o.copyWith(contrast: v)),
          ),
          const SizedBox(height: 14),
          _Choice<DisplayDensity>(
            label: 'ปริมาณข้อมูลบนหน้าจอ',
            values: DisplayDensity.values,
            value: o.density,
            name: (v) => v.label,
            onChanged: (v) => display.set(o.copyWith(density: v)),
          ),
        ],
      ),
    );
  }
}

class _Choice<T> extends StatelessWidget {
  const _Choice({required this.label, required this.values, required this.value, required this.name, required this.onChanged});

  final String label;
  final List<T> values;
  final T value;
  final String Function(T) name;
  final ValueChanged<T> onChanged;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(label, style: const TextStyle(fontWeight: FontWeight.w600)),
        const SizedBox(height: 8),
        SegmentedButton<T>(
          showSelectedIcon: false,
          style: SegmentedButton.styleFrom(
            minimumSize: const Size(0, 48),
            backgroundColor: t.surface,
            foregroundColor: t.ink,
            selectedBackgroundColor: t.primary,
            selectedForegroundColor: t.onPrimary,
            side: BorderSide(color: t.border, width: t.borderWidth),
          ),
          segments: [for (final v in values) ButtonSegment(value: v, label: Text(name(v)))],
          selected: {value},
          onSelectionChanged: (s) => onChanged(s.first),
        ),
      ],
    );
  }
}

class _PresetTile extends StatelessWidget {
  const _PresetTile({required this.preset, required this.chosen, required this.brightness, required this.onTap});

  final DisplayPreset preset;
  final bool chosen;
  final Brightness brightness;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final sampleBrightness = preset.dark == null ? brightness : (preset.dark! ? Brightness.dark : Brightness.light);
    final s = AppTokens.forContrast(sampleBrightness, preset.options.contrast);
    final k = preset.options.size.scale;
    final simple = preset.options.density == DisplayDensity.simple;

    return Semantics(
      button: true,
      selected: chosen,
      label: '${preset.name}. ${preset.note}',
      excludeSemantics: true,
      child: Material(
        color: t.surface,
        shape: RoundedRectangleBorder(
          borderRadius: AppRadius.input,
          side: BorderSide(color: chosen ? t.primary : t.border, width: chosen ? 2.5 : t.borderWidth),
        ),
        child: InkWell(
          customBorder: const RoundedRectangleBorder(borderRadius: AppRadius.input),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(child: Text(preset.name, style: text.titleMedium)),
                    if (chosen) Icon(Icons.check_circle, color: t.accent, size: 22),
                  ],
                ),
                const SizedBox(height: 8),
                // A miniature of what this look does to a table tile, in its own colours and text size.
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: s.bg,
                    borderRadius: AppRadius.tile,
                    border: Border.all(color: s.border, width: s.borderWidth),
                  ),
                  child: Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                        decoration: BoxDecoration(
                          color: s.accent,
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: s.ink.withValues(alpha: 0.6), width: 2),
                        ),
                        child: Column(
                          children: [
                            Text('โต๊ะ', style: TextStyle(fontSize: 10 * k, color: s.onAccent)),
                            Text('12', style: TextStyle(fontFamily: AppFonts.display, fontSize: 18 * k, fontWeight: FontWeight.w700, color: s.onAccent)),
                          ],
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('พร้อมเก็บ', style: TextStyle(fontSize: 13 * k, fontWeight: FontWeight.w700, color: s.ink)),
                            if (!simple) Text('เก็บได้อีก 3 วัน', style: TextStyle(fontSize: 11 * k, color: s.muted)),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 8),
                Text(preset.note, style: text.bodySmall),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
