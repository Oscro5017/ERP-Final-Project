import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../theme/display_options.dart';
import 'theme_provider.dart';

/// Text size, contrast and detail level, remembered on this phone.
class DisplayProvider with ChangeNotifier {
  static const _key = 'display_options';

  DisplayOptions _options = const DisplayOptions();
  DisplayOptions get options => _options;

  bool get simple => _options.density == DisplayDensity.simple;

  Future<void> load() async {
    final prefs = await SharedPreferences.getInstance();
    _options = parse(prefs.getString(_key));
    notifyListeners();
  }

  /// "size,contrast,density" by enum name; anything unreadable falls back to the defaults.
  static DisplayOptions parse(String? saved) {
    final parts = (saved ?? '').split(',');
    if (parts.length != 3) return const DisplayOptions();
    return DisplayOptions(
      size: DisplaySize.values.firstWhere((v) => v.name == parts[0], orElse: () => DisplaySize.normal),
      contrast: DisplayContrast.values.firstWhere((v) => v.name == parts[1], orElse: () => DisplayContrast.normal),
      density: DisplayDensity.values.firstWhere((v) => v.name == parts[2], orElse: () => DisplayDensity.detail),
    );
  }

  static String encode(DisplayOptions o) => '${o.size.name},${o.contrast.name},${o.density.name}';

  Future<void> set(DisplayOptions options) async {
    if (options == _options) return;
    _options = options;
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    if (options == const DisplayOptions()) {
      await prefs.remove(_key);
    } else {
      await prefs.setString(_key, encode(options));
    }
  }

  Future<void> applyPreset(DisplayPreset preset, ThemeProvider theme) async {
    await set(preset.options);
    final dark = preset.dark;
    if (dark != null) await theme.setMode(dark ? ThemeMode.dark : ThemeMode.light);
  }
}
