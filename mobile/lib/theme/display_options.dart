// Reading options (docs/UI_GUIDE.md §12): text size, contrast and how much detail a screen shows.
// The same names and presets as the web app, so what is shown to the farm owner on one is the other.

/// Text size on top of the phone's own setting.
enum DisplaySize {
  normal('ปกติ', 1.0),
  large('ใหญ่', 1.2),
  xlarge('ใหญ่มาก', 1.4);

  const DisplaySize(this.label, this.scale);
  final String label;
  final double scale;
}

enum DisplayContrast {
  normal('ปกติ'),
  clear('ชัด'),
  max('ชัดที่สุด');

  const DisplayContrast(this.label);
  final String label;
}

enum DisplayDensity {
  detail('ละเอียด'),
  simple('เรียบง่าย');

  const DisplayDensity(this.label);
  final String label;
}

class DisplayOptions {
  const DisplayOptions({this.size = DisplaySize.normal, this.contrast = DisplayContrast.normal, this.density = DisplayDensity.detail});

  final DisplaySize size;
  final DisplayContrast contrast;
  final DisplayDensity density;

  DisplayOptions copyWith({DisplaySize? size, DisplayContrast? contrast, DisplayDensity? density}) =>
      DisplayOptions(size: size ?? this.size, contrast: contrast ?? this.contrast, density: density ?? this.density);

  @override
  bool operator ==(Object other) =>
      other is DisplayOptions && other.size == size && other.contrast == contrast && other.density == density;

  @override
  int get hashCode => Object.hash(size, contrast, density);
}

/// Ready-made looks to compare with the farm owner. [dark] null leaves the light/dark choice alone.
class DisplayPreset {
  const DisplayPreset(this.id, this.name, this.note, this.options, {this.dark});

  final String id, name, note;
  final DisplayOptions options;
  final bool? dark;
}

const displayPresets = <DisplayPreset>[
  DisplayPreset('default', 'แบบเดิม', 'หน้าตาปัจจุบัน', DisplayOptions()),
  DisplayPreset('bigger', 'ตัวโตขึ้น', 'สีเหมือนเดิม ตัวอักษรและปุ่มใหญ่ขึ้น', DisplayOptions(size: DisplaySize.large)),
  DisplayPreset(
    'clear',
    'ตัวโต ชัดเจน',
    'ตัวใหญ่ ขอบและตัวหนังสือเข้มขึ้น ข้อมูลครบเท่าเดิม',
    DisplayOptions(size: DisplaySize.large, contrast: DisplayContrast.clear),
    dark: false,
  ),
  DisplayPreset(
    'calm',
    'ชัดและเรียบง่าย',
    'ตัวใหญ่ ชัด และแสดงเฉพาะข้อมูลสำคัญ กดดูรายละเอียดเอา',
    DisplayOptions(size: DisplaySize.large, contrast: DisplayContrast.clear, density: DisplayDensity.simple),
    dark: false,
  ),
  DisplayPreset(
    'max',
    'ใหญ่มาก ขาวดำ',
    'ตัวใหญ่ที่สุด ขาว-ดำ ขอบหนา เรียบง่าย',
    DisplayOptions(size: DisplaySize.xlarge, contrast: DisplayContrast.max, density: DisplayDensity.simple),
    dark: false,
  ),
  DisplayPreset(
    'night',
    'กลางคืน ชัดเจน',
    'พื้นมืด ตัวสว่าง ไม่แสบตาตอนค่ำ',
    DisplayOptions(size: DisplaySize.large, contrast: DisplayContrast.clear, density: DisplayDensity.simple),
    dark: true,
  ),
];
