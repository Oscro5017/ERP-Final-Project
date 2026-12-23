import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import '../theme/motion.dart';
import 'calendar_screen.dart';
import 'dashboard_screen.dart';
import 'crop_cycles_screen.dart';
import 'input_applications_screen.dart';
import 'orders_screen.dart';
import 'stock_screen.dart';
import 'tasks_screen.dart';
import 'weather_screen.dart';
import 'customer_screen.dart';
import 'settings_screen.dart';

class _Tab {
  const _Tab(this.label, this.title, this.icon);
  final String label;
  final String title;
  final IconData icon;
}

/// App shell: floating capsule menu (docs/UI_GUIDE.md §6 "เมนู").
class MainShell extends StatefulWidget {
  const MainShell({super.key});

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  int _currentIndex = 0;

  static const _tabs = [
    _Tab('หน้าแรก', 'ภาพรวมฟาร์ม', Icons.home_outlined),
    _Tab('ฟาร์ม', 'รอบการผลิต', Icons.grass_outlined),
    _Tab('คลัง', 'สินค้าและคลัง', Icons.inventory_2_outlined),
    _Tab('กิจกรรม', 'งานที่ต้องทำ', Icons.event_note_outlined),
    _Tab('เพิ่มเติม', 'เพิ่มเติม', Icons.more_horiz),
  ];

  static const _screens = [DashboardScreen(), CropCyclesScreen(), StockScreen(), TasksScreen(), MoreScreen()];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      // Home, Farm, Stock and Activities draw their own headers (see docs/ui-mockups).
      appBar: _currentIndex <= 3 ? null : AppBar(title: Text(_tabs[_currentIndex].title)),
      // Fade-through between tabs: the old tab fades out while the new one fades and settles in.
      body: AnimatedSwitcher(
        duration: Motion.of(context, Motion.medium),
        switchInCurve: Motion.ease,
        switchOutCurve: Curves.easeIn,
        // Fade only: scaling a whole page re-rasterises every card (and the blur) each frame.
        transitionBuilder: (child, animation) => FadeTransition(opacity: animation, child: child),
        child: KeyedSubtree(key: ValueKey(_currentIndex), child: _screens[_currentIndex]),
      ),
      bottomNavigationBar: _FloatingNav(
        tabs: _tabs,
        currentIndex: _currentIndex,
        onSelected: (index) => setState(() => _currentIndex = index),
      ),
    );
  }
}

class _FloatingNav extends StatelessWidget {
  const _FloatingNav({required this.tabs, required this.currentIndex, required this.onSelected});

  final List<_Tab> tabs;
  final int currentIndex;
  final ValueChanged<int> onSelected;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return SafeArea(
      minimum: const EdgeInsets.fromLTRB(16, 0, 16, 18),
      child: Container(
        height: 64,
        padding: const EdgeInsets.all(8),
        // In the clear / highest-contrast looks the menu sits on the card surface, so it is outlined like a card.
        decoration: BoxDecoration(
          color: t.navBg,
          borderRadius: AppRadius.pill,
          boxShadow: t.navShadow,
          border: t.navBg == t.surface ? Border.all(color: t.border, width: t.borderWidth) : null,
        ),
        // The selected tab is two units wide; widths animate so the capsule slides between tabs.
        child: LayoutBuilder(
          builder: (context, box) {
            final unit = box.maxWidth / (tabs.length + 1);
            return Row(
              // Stretch so every item (and the selected capsule) fills the bar's height.
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (var i = 0; i < tabs.length; i++)
                  AnimatedContainer(
                    duration: Motion.of(context, Motion.medium),
                    curve: Motion.emphasized,
                    width: i == currentIndex ? unit * 2 : unit,
                    child: _NavItem(tab: tabs[i], selected: i == currentIndex, onTap: () => onSelected(i)),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _NavItem extends StatelessWidget {
  const _NavItem({required this.tab, required this.selected, required this.onTap});

  final _Tab tab;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final d = Motion.of(context, Motion.medium);
    return Semantics(
      button: true,
      selected: selected,
      label: tab.label,
      excludeSemantics: true,
      child: Tooltip(
        message: selected ? '' : tab.label,
        child: AnimatedContainer(
          duration: d,
          curve: Motion.emphasized,
          decoration: ShapeDecoration(
            color: selected ? t.navActive : t.navActive.withValues(alpha: 0),
            shape: const StadiumBorder(),
          ),
          child: Material(
            type: MaterialType.transparency,
            child: InkWell(
              customBorder: const StadiumBorder(),
              onTap: onTap,
              child: ClipRect(
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    AnimatedScale(
                      scale: selected ? 1 : 1.08,
                      duration: d,
                      curve: Motion.ease,
                      child: TweenAnimationBuilder<Color?>(
                        tween: ColorTween(end: selected ? t.navActiveInk : t.navIcon),
                        duration: d,
                        builder: (context, c, _) => Icon(tab.icon, size: 22, color: c),
                      ),
                    ),
                    // Label grows in beside the icon only on the selected tab.
                    Flexible(
                      child: AnimatedSize(
                        duration: d,
                        curve: Motion.emphasized,
                        child: selected
                            ? Padding(
                                padding: const EdgeInsets.only(left: 6),
                                child: Text(
                                  tab.label,
                                  maxLines: 1,
                                  softWrap: false,
                                  overflow: TextOverflow.fade,
                                  style: TextStyle(fontWeight: FontWeight.w600, fontSize: 14, color: t.navActiveInk),
                                ),
                              )
                            : const SizedBox.shrink(),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// "เพิ่มเติม" tab: screens that don't get their own tab.
class MoreScreen extends StatelessWidget {
  const MoreScreen({super.key});

  static final _items = <(String, String, IconData, Widget Function())>[
    ('ออเดอร์ลูกค้า', 'ออเดอร์ ส่งของ และวันส่ง', Icons.receipt_long_outlined, () => const OrdersScreen()),
    (
      'ปฏิทิน',
      'งาน อากาศ และเงินแต่ละวัน',
      Icons.calendar_month_outlined,
      () => const CalendarScreen(showTitle: false),
    ),
    ('บันทึกปุ๋ย/ยา', 'ประวัติการให้ปุ๋ยและพ่นยา', Icons.science_outlined, () => const InputApplicationsScreen()),
    ('สภาพอากาศ', 'พยากรณ์และข้อมูลย้อนหลัง', Icons.wb_sunny_outlined, () => const WeatherScreen()),
    ('ลูกค้า', 'รายชื่อลูกค้า', Icons.people_outline, () => const CustomerScreen()),
    ('ตั้งค่า', 'บัญชีและการเชื่อมต่อ', Icons.settings_outlined, () => const SettingsScreen()),
  ];

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
      children: [
        Container(
          decoration: BoxDecoration(
            color: t.surface,
            borderRadius: AppRadius.card,
            border: Border.all(color: t.border),
            boxShadow: t.shadow,
          ),
          clipBehavior: Clip.antiAlias,
          child: Material(
            type: MaterialType.transparency,
            child: Column(
              children: [
                for (var i = 0; i < _items.length; i++) ...[
                  if (i > 0) const Divider(indent: 68),
                  ListTile(
                    minVerticalPadding: 12,
                    leading: Container(
                      width: 38,
                      height: 38,
                      decoration: BoxDecoration(color: t.green1, borderRadius: AppRadius.tile),
                      child: Icon(_items[i].$3, color: t.accent, size: 22),
                    ),
                    title: Text(_items[i].$1, style: text.titleMedium),
                    subtitle: Text(_items[i].$2, style: text.bodySmall),
                    trailing: Icon(Icons.chevron_right, color: t.muted),
                    onTap: () => Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => AppBackground(
                          child: Scaffold(
                            appBar: AppBar(title: Text(_items[i].$1)),
                            body: _items[i].$4(),
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ],
    );
  }
}
