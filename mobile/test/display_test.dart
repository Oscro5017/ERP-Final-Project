import 'package:erp_oganic_farm/providers/display_provider.dart';
import 'package:erp_oganic_farm/providers/theme_provider.dart';
import 'package:erp_oganic_farm/theme/app_theme.dart';
import 'package:erp_oganic_farm/theme/display_options.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

double ratio(Color a, Color b) {
  final la = a.computeLuminance(), lb = b.computeLuminance();
  final hi = la > lb ? la : lb, lo = la > lb ? lb : la;
  return (hi + 0.05) / (lo + 0.05);
}

void main() {
  group('contrast of the reading options', () {
    for (final brightness in Brightness.values) {
      for (final contrast in [DisplayContrast.clear, DisplayContrast.max]) {
        test('${brightness.name} / ${contrast.name}: text >= 7:1, outlines >= 3:1', () {
          final t = AppTokens.forContrast(brightness, contrast);
          final text = {
            'ink on surface': ratio(t.ink, t.surface),
            'ink on bg': ratio(t.ink, t.bg),
            'muted on surface': ratio(t.muted, t.surface),
            'muted on bg': ratio(t.muted, t.bg),
            'accent on surface': ratio(t.accent, t.surface),
            'low on surface': ratio(t.low, t.surface),
            'ink on green1': ratio(t.ink, t.green1),
            'onGreen2 on green2': ratio(t.onGreen2, t.green2),
            'onAccent on accent': ratio(t.onAccent, t.accent),
            'onPrimary on primary': ratio(t.onPrimary, t.primary),
            'warnInk on warnBg': ratio(t.warnInk, t.warnBg),
            'sandInk on sand': ratio(t.sandInk, t.sand),
            'navIcon on navBg': ratio(t.navIcon, t.navBg),
            'navActiveInk on navActive': ratio(t.navActiveInk, t.navActive),
          };
          text.forEach((name, r) => expect(r, greaterThanOrEqualTo(7), reason: '$name is ${r.toStringAsFixed(2)}'));
          expect(ratio(t.border, t.surface), greaterThanOrEqualTo(3));
          expect(ratio(t.border, t.bg), greaterThanOrEqualTo(3));
          // The menu is drawn on the card surface here, so it must be outlined like one.
          expect(t.navBg, t.surface);
          expect(ratio(t.navActive, t.navBg), greaterThanOrEqualTo(3));
        });
      }
    }

    test('the normal look is left exactly as it was', () {
      expect(identical(AppTokens.forContrast(Brightness.light, DisplayContrast.normal), AppTokens.light), isTrue);
      expect(identical(AppTokens.forContrast(Brightness.dark, DisplayContrast.normal), AppTokens.dark), isTrue);
    });

    test('only the highest contrast thickens outlines', () {
      expect(AppTokens.forContrast(Brightness.light, DisplayContrast.clear).borderWidth, 1);
      expect(AppTokens.forContrast(Brightness.light, DisplayContrast.max).borderWidth, 2);
    });
  });

  group('DisplayProvider', () {
    setUp(() => SharedPreferences.setMockInitialValues({}));

    test('starts at the defaults', () async {
      final p = DisplayProvider();
      await p.load();
      expect(p.options, const DisplayOptions());
      expect(p.simple, isFalse);
    });

    test('remembers a choice across launches', () async {
      final p = DisplayProvider();
      await p.set(const DisplayOptions(size: DisplaySize.xlarge, contrast: DisplayContrast.max, density: DisplayDensity.simple));
      final again = DisplayProvider();
      await again.load();
      expect(again.options.size, DisplaySize.xlarge);
      expect(again.options.contrast, DisplayContrast.max);
      expect(again.simple, isTrue);
    });

    test('going back to the defaults forgets the saved choice', () async {
      final p = DisplayProvider();
      await p.set(const DisplayOptions(size: DisplaySize.large));
      await p.set(const DisplayOptions());
      final prefs = await SharedPreferences.getInstance();
      expect(prefs.getString('display_options'), isNull);
    });

    test('unreadable saved text falls back to the defaults', () {
      expect(DisplayProvider.parse('nonsense'), const DisplayOptions());
      expect(DisplayProvider.parse('large,max'), const DisplayOptions());
      expect(DisplayProvider.parse('huge,clear,simple').size, DisplaySize.normal);
      expect(DisplayProvider.parse(null), const DisplayOptions());
    });

    test('a preset sets the options and, when it names a theme, the theme too', () async {
      final display = DisplayProvider();
      final theme = ThemeProvider();
      final night = displayPresets.firstWhere((p) => p.id == 'night');
      await display.applyPreset(night, theme);
      expect(display.options, night.options);
      expect(theme.mode, ThemeMode.dark);

      final bigger = displayPresets.firstWhere((p) => p.id == 'bigger');
      await display.applyPreset(bigger, theme);
      expect(theme.mode, ThemeMode.dark, reason: 'a preset with no theme leaves the choice alone');
    });
  });

  test('presets are distinct looks and the first one is the current look', () {
    expect(displayPresets.first.options, const DisplayOptions());
    final seen = <String>{};
    for (final p in displayPresets) {
      expect(seen.add('${DisplayProvider.encode(p.options)}|${p.dark}'), isTrue, reason: '${p.name} repeats another preset');
    }
  });
}
