// Farm calendar: a month grid to look back at what was done each day, the weather that day and money in/out.
// Same data and wording as the web page /calendar (web/src/pages/farm/FarmCalendar.jsx).
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/crop_cycle.dart';
import '../models/finance_entry.dart';
import '../models/task_item.dart';
import '../models/weather.dart';
import '../providers/auth_provider.dart';
import '../providers/display_provider.dart';
import '../services/api_service.dart';
import '../theme/app_theme.dart';
import '../theme/display_options.dart';
import '../theme/motion.dart';
import '../widgets/app_ui.dart';

const _weekdayHeads = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'];
const _weekdayLong = ['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์', 'อาทิตย์'];
const _monthsLong = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
];

/// A day with at least this much rain counts as a rain day.
const _rainMm = 1.0;

String _iso(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
DateTime _day(String iso) => DateTime.parse(iso.substring(0, 10));
String _monthTitle(DateTime d) => '${_monthsLong[d.month - 1]} ${d.year + 543}';
String _dayTitle(DateTime d) => 'วัน${_weekdayLong[d.weekday - 1]}ที่ ${d.day} ${_monthsLong[d.month - 1]} ${d.year + 543}';

String _relative(DateTime d, DateTime today) {
  final diff = DateTime(d.year, d.month, d.day).difference(DateTime(today.year, today.month, today.day)).inDays;
  if (diff == 0) return 'วันนี้';
  if (diff == -1) return 'เมื่อวาน';
  if (diff == 1) return 'พรุ่งนี้';
  return diff < 0 ? '${-diff} วันก่อน' : 'อีก $diff วัน';
}

/// Activity kind: label, icon and tag tone (inputs = sand, alerts = warn, the rest sage; UI_GUIDE §6).
enum _Tone { normal, input, alert }

class _Kind {
  const _Kind(this.label, this.icon, [this.tone = _Tone.normal]);
  final String label;
  final IconData icon;
  final _Tone tone;
}

const _kinds = {
  'nursery': _Kind('เพาะเมล็ด', Icons.spa_outlined),
  'transplant': _Kind('ย้ายปลูก', Icons.yard_outlined),
  'harvest': _Kind('เก็บเกี่ยว', Icons.content_cut),
  'fertilize': _Kind('ให้ปุ๋ย', Icons.science_outlined, _Tone.input),
  'spray': _Kind('พ่นยา', Icons.water_drop_outlined, _Tone.input),
  'cleanup': _Kind('ทำความสะอาด', Icons.cleaning_services_outlined),
  'stock_alert': _Kind('ของใกล้หมด', Icons.inventory_2_outlined, _Tone.alert),
  'order_planting': _Kind('ปลูกตามออร์เดอร์', Icons.spa_outlined),
  'general': _Kind('งานทั่วไป', Icons.build_outlined),
};
_Kind _kindOf(String kind) => _kinds[kind] ?? _kinds['general']!;

(Color, Color) _toneColors(AppTokens t, _Tone tone) => switch (tone) {
  _Tone.input => (t.sand, t.sandInk),
  _Tone.alert => (t.warnBg, t.warnInk),
  _Tone.normal => (t.green1, t.accent),
};

/// Which activity kinds each filter chip keeps. Weather and money always show.
const _filters = <String, List<String>?>{
  'ทั้งหมด': null,
  'ปลูก': ['nursery', 'transplant', 'order_planting'],
  'ดูแลแปลง': ['fertilize', 'spray', 'cleanup', 'general'],
  'เก็บเกี่ยว': ['harvest'],
};

IconData _weatherIcon(String condition, double rainfall) {
  if (condition.contains('พายุ')) return Icons.thunderstorm_outlined;
  if (condition.contains('ฝน') || rainfall >= _rainMm) return Icons.umbrella_outlined;
  if (condition.contains('หมอก')) return Icons.foggy;
  if (condition.contains('แจ่มใส')) return Icons.wb_sunny_outlined;
  if (condition.contains('โปร่ง') || condition.contains('บางส่วน')) return Icons.filter_drama_outlined;
  return Icons.cloud_outlined;
}

/// A crop cycle date that marks a day even when no activity was logged for it.
class _Milestone {
  const _Milestone(this.cycle, this.kind, this.label);
  final CropCycle cycle;
  final String kind;
  final String label;
}

class _DayInfo {
  final tasks = <TaskItem>[];
  final milestones = <_Milestone>[];
  final entries = <FinanceEntry>[];
  WeatherInfo? weather;
  WeatherInfo? forecast;

  WeatherInfo? get anyWeather => weather ?? forecast;
  int get count => tasks.length + milestones.length;
  int get doneCount => tasks.where((x) => x.isCompleted).length + milestones.length;
}

class CalendarScreen extends StatefulWidget {
  const CalendarScreen({super.key, this.showTitle = true});

  final bool showTitle;

  @override
  State<CalendarScreen> createState() => _CalendarScreenState();
}

class _CalendarScreenState extends State<CalendarScreen> {
  final _detailKey = GlobalKey();
  late DateTime _today = _todayDate();
  late DateTime _selected = _today;
  String _filter = 'ทั้งหมด';

  bool _loading = true;
  List<TaskItem> _tasks = [];
  List<WeatherInfo> _weather = [];
  List<FinanceEntry> _entries = [];
  List<CropCycle> _cycles = [];
  List<WeatherInfo> _forecast = [];
  final _failed = <String>[];
  int _request = 0;

  static DateTime _todayDate() {
    final now = DateTime.now();
    return DateTime(now.year, now.month, now.day);
  }

  /// Whole Monday-first weeks covering the month of [_selected].
  List<DateTime> get _gridDays {
    final first = DateTime(_selected.year, _selected.month, 1);
    final last = DateTime(_selected.year, _selected.month + 1, 0);
    final start = DateTime(first.year, first.month, first.day - (first.weekday - 1));
    final end = DateTime(last.year, last.month, last.day + (7 - last.weekday));
    return [for (var d = start; !d.isAfter(end); d = DateTime(d.year, d.month, d.day + 1)) d];
  }

  @override
  void initState() {
    super.initState();
    ApiService.getCropCycles().then((v) {
      if (mounted) setState(() => _cycles = v);
    }).catchError((_) {});
    ApiService.getWeatherForecast().then((v) {
      if (mounted) setState(() => _forecast = v);
    }).catchError((_) {});
    _load();
  }

  Future<T?> _attempt<T>(String name, Future<T> Function() call) async {
    try {
      return await call();
    } catch (_) {
      _failed.add(name);
      return null;
    }
  }

  Future<void> _load() async {
    final request = ++_request;
    final days = _gridDays;
    final from = _iso(days.first), to = _iso(days.last);
    setState(() {
      _loading = true;
      _failed.clear();
    });
    final results = await Future.wait([
      _attempt('กิจกรรม', () => ApiService.getTasksBetween(from, to)),
      _attempt('สภาพอากาศ', () => ApiService.getWeatherHistoryBetween(from, to)),
      _attempt('การเงิน', () => ApiService.getFinanceEntriesBetween(from, to)),
    ]);
    if (!mounted || request != _request) return;
    setState(() {
      _tasks = (results[0] as List<TaskItem>?) ?? [];
      _weather = (results[1] as List<WeatherInfo>?) ?? [];
      _entries = (results[2] as List<FinanceEntry>?) ?? [];
      _loading = false;
    });
  }

  void _goMonth(int months) {
    final first = DateTime(_selected.year, _selected.month + months, 1);
    setState(() => _selected = first.year == _today.year && first.month == _today.month ? _today : first);
    _load();
  }

  void _goToday() {
    final sameMonth = _selected.year == _today.year && _selected.month == _today.month;
    setState(() {
      _today = _todayDate();
      _selected = _today;
    });
    if (!sameMonth) _load();
  }

  void _select(DateTime d) {
    if (d.month != _selected.month || d.year != _selected.year) {
      setState(() => _selected = d);
      _load();
    } else {
      setState(() => _selected = d);
    }
    // The detail card sits under the grid: bring it into view.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final target = _detailKey.currentContext;
      if (target != null) {
        Scrollable.ensureVisible(target, duration: Motion.of(context, Motion.medium), curve: Motion.ease);
      }
    });
  }

  Map<String, _DayInfo> _byDay(String from, String to) {
    final map = <String, _DayInfo>{};
    _DayInfo at(String iso) => map.putIfAbsent(iso, _DayInfo.new);
    final kinds = _filters[_filter];
    bool shown(String kind) => kinds == null || kinds.contains(kind);
    final todayIso = _iso(_today);

    for (final task in _tasks) {
      if (shown(task.kind) && task.dueDate.length >= 10) at(task.dueDate.substring(0, 10)).tasks.add(task);
    }
    for (final log in _weather) {
      at(log.date).weather = log;
    }
    for (final day in _forecast) {
      if (day.date.compareTo(todayIso) >= 0 && day.date.compareTo(from) >= 0 && day.date.compareTo(to) <= 0) {
        at(day.date).forecast = day;
      }
    }
    for (final entry in _entries) {
      if (entry.entryDate.length >= 10) at(entry.entryDate.substring(0, 10)).entries.add(entry);
    }
    for (final cycle in _cycles) {
      for (final (date, kind, label) in [
        (cycle.nurseryStart, 'nursery', 'เริ่มเพาะ'),
        (cycle.transplantDate, 'transplant', 'ย้ายลงโต๊ะ'),
        (cycle.harvestDate, 'harvest', 'เก็บเกี่ยวครบรอบ'),
      ]) {
        if (date == null || date.length < 10 || !shown(kind)) continue;
        final iso = date.substring(0, 10);
        if (iso.compareTo(from) < 0 || iso.compareTo(to) > 0) continue;
        final day = at(iso);
        if (day.tasks.any((x) => x.cycleCode == cycle.cycleCode && x.kind == kind)) continue;
        day.milestones.add(_Milestone(cycle, kind, label));
      }
    }
    return map;
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final isOwner = Provider.of<AuthProvider>(context).isOwner;
    final days = _gridDays;
    final byDay = _byDay(_iso(days.first), _iso(days.last));
    final selectedInfo = byDay[_iso(_selected)] ?? _DayInfo();

    return SafeArea(
      bottom: false,
      child: RefreshIndicator(
        onRefresh: _load,
        color: t.primary,
        child: ListView(
          // Bottom space keeps the last card clear of the floating menu (UI_GUIDE §6).
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 104),
          children: [
            Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('ย้อนดูงาน อากาศ และเงินแต่ละวัน', style: text.bodySmall),
                      // Opened from "เพิ่มเติม" the app bar already names the page.
                      if (widget.showTitle) Text('ปฏิทิน', style: text.headlineSmall),
                    ],
                  ),
                ),
                if (_selected != _today)
                  OutlinedButton.icon(
                    onPressed: _goToday,
                    icon: const Icon(Icons.today_outlined, size: 18),
                    label: const Text('วันนี้'),
                    style: OutlinedButton.styleFrom(minimumSize: const Size(0, 44)),
                  ),
              ],
            ),
            if (!isOwner) ...[
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                decoration: BoxDecoration(color: t.warnBg, borderRadius: const BorderRadius.all(Radius.circular(18))),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Icon(Icons.lock_outline, size: 18, color: t.warnInk),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        'กำลังดูในสิทธิ์นักพัฒนา ชื่องานบางรายการและจำนวนเงินถูกปิดไว้',
                        style: TextStyle(fontSize: 13, color: t.warnInk),
                      ),
                    ),
                  ],
                ),
              ),
            ],
            const SizedBox(height: 14),
            AppCard(
              appear: false,
              padding: const EdgeInsets.fromLTRB(10, 10, 10, 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      _RoundButton(icon: Icons.chevron_left, label: 'เดือนก่อน', onTap: () => _goMonth(-1)),
                      Expanded(
                        child: Semantics(
                          liveRegion: true,
                          child: Text(
                            _monthTitle(_selected),
                            textAlign: TextAlign.center,
                            style: TextStyle(fontFamily: AppFonts.display, fontSize: 19, fontWeight: FontWeight.w700, color: t.ink),
                          ),
                        ),
                      ),
                      _RoundButton(icon: Icons.chevron_right, label: 'เดือนถัดไป', onTap: () => _goMonth(1)),
                    ],
                  ),
                  const SizedBox(height: 10),
                  SizedBox(
                    height: 38,
                    child: ListView(
                      scrollDirection: Axis.horizontal,
                      children: [
                        for (final name in _filters.keys)
                          Padding(
                            padding: const EdgeInsets.only(right: 8),
                            child: _FilterChip(
                              label: name,
                              selected: _filter == name,
                              onTap: () => setState(() => _filter = name),
                            ),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      for (final head in _weekdayHeads)
                        Expanded(
                          child: ExcludeSemantics(
                            child: Text(
                              head,
                              textAlign: TextAlign.center,
                              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: t.muted),
                            ),
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  AnimatedOpacity(
                    opacity: _loading ? 0.55 : 1,
                    duration: Motion.of(context, Motion.quick),
                    child: Column(
                      children: [
                        for (var week = 0; week < days.length ~/ 7; week++)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 4),
                            child: Row(
                              children: [
                                for (final d in days.sublist(week * 7, week * 7 + 7))
                                  Expanded(
                                    child: Padding(
                                      padding: const EdgeInsets.symmetric(horizontal: 2),
                                      child: _DayCell(
                                        date: d,
                                        info: byDay[_iso(d)],
                                        inMonth: d.month == _selected.month,
                                        isToday: d == _today,
                                        isSelected: d == _selected,
                                        onTap: () => _select(d),
                                      ),
                                    ),
                                  ),
                              ],
                            ),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 14,
                    runSpacing: 4,
                    children: [
                      // Same marks as the days: ticks and clocks in the simple look, dots otherwise.
                      _Legend(
                        dot: context.watch<DisplayProvider>().simple
                            ? Icon(Icons.check, size: 15, color: t.accent)
                            : const _Dot(done: true, selected: false),
                        label: 'ทำแล้ว',
                      ),
                      _Legend(
                        dot: context.watch<DisplayProvider>().simple
                            ? Icon(Icons.schedule, size: 15, color: t.warnInk)
                            : const _Dot(done: false, selected: false),
                        label: 'รอทำ/ค้าง',
                      ),
                    ],
                  ),
                  if (_failed.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    Text(
                      'โหลดข้อมูล${_failed.join(', ')}ไม่สำเร็จ ดึงลงเพื่อลองใหม่',
                      style: TextStyle(fontSize: 13, color: t.low),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 12),
            KeyedSubtree(
              key: _detailKey,
              child: _DayDetail(date: _selected, today: _today, info: selectedInfo, loading: _loading),
            ),
            const SizedBox(height: 12),
            _MonthSummary(
              month: _selected,
              today: _today,
              tasks: _tasks,
              weather: _weather,
              entries: _entries,
              loading: _loading,
            ),
          ],
        ),
      ),
    );
  }
}

class _RoundButton extends StatelessWidget {
  const _RoundButton({required this.icon, required this.label, required this.onTap});

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return Tooltip(
      message: label,
      child: Container(
        decoration: BoxDecoration(
          color: t.surface,
          shape: BoxShape.circle,
          border: Border.all(color: t.border),
          boxShadow: t.shadowSm,
        ),
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            customBorder: const CircleBorder(),
            onTap: onTap,
            child: SizedBox.square(dimension: 44, child: Icon(icon, color: t.ink)),
          ),
        ),
      ),
    );
  }
}

/// Filter chip (UI_GUIDE §6): capsule 38 high, selected = primary.
class _FilterChip extends StatelessWidget {
  const _FilterChip({required this.label, required this.selected, required this.onTap});

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return Semantics(
      button: true,
      selected: selected,
      label: label,
      excludeSemantics: true,
      child: AnimatedContainer(
        duration: Motion.of(context, Motion.quick),
        decoration: BoxDecoration(
          color: selected ? t.primary : t.surface,
          borderRadius: AppRadius.pill,
          border: Border.all(color: selected ? t.primary : t.border),
          boxShadow: selected ? t.shadowSm : null,
        ),
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            customBorder: const StadiumBorder(),
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Center(
                child: Text(
                  label,
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: selected ? FontWeight.w600 : FontWeight.w400,
                    color: selected ? t.onPrimary : t.ink,
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _DayCell extends StatelessWidget {
  const _DayCell({
    required this.date,
    required this.info,
    required this.inMonth,
    required this.isToday,
    required this.isSelected,
    required this.onTap,
  });

  final DateTime date;
  final _DayInfo? info;
  final bool inMonth, isToday, isSelected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final weather = info?.anyWeather;
    final count = info?.count ?? 0;
    final done = info?.doneCount ?? 0;
    final simple = context.watch<DisplayProvider>().options.density == DisplayDensity.simple;
    // Cells grow with the text size so bigger text is not cut off.
    final grow = MediaQuery.textScalerOf(context).scale(1).clamp(1.0, 1.6);
    final ink = isSelected ? t.onPrimary : (inMonth ? t.ink : t.muted);

    final label = [
      _dayTitle(date),
      if (weather != null)
        '${weather.condition} สูงสุด ${weather.tempMax.round()} องศา${info?.weather == null ? ' (พยากรณ์)' : ''}',
      count == 0 ? 'ไม่มีกิจกรรม' : '$count รายการ ทำแล้ว $done',
    ].join(' · ');

    return Semantics(
      button: true,
      selected: isSelected,
      label: label,
      excludeSemantics: true,
      child: AnimatedContainer(
        duration: Motion.of(context, Motion.quick),
        curve: Motion.ease,
        height: (simple ? 84 : 66) * grow,
        decoration: BoxDecoration(
          color: isSelected ? t.primary : (inMonth ? t.surface : t.surface.withValues(alpha: 0)),
          borderRadius: AppRadius.tile,
          border: Border.all(
            color: isSelected ? t.primary : (inMonth ? t.border : t.border.withValues(alpha: 0)),
            width: t.borderWidth,
          ),
          boxShadow: isSelected ? t.shadowSm : null,
        ),
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            borderRadius: AppRadius.tile,
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 5),
              child: Column(
                children: [
                  Container(
                    // Grows with the text so a two-digit day is not cut when the text size is big.
                    constraints: const BoxConstraints(minWidth: 24, minHeight: 24),
                    padding: const EdgeInsets.symmetric(horizontal: 3),
                    alignment: Alignment.center,
                    decoration: isToday && !isSelected ? BoxDecoration(color: t.accent, borderRadius: BorderRadius.circular(14)) : null,
                    child: Text(
                      '${date.day}',
                      softWrap: false,
                      style: TextStyle(
                        fontFamily: AppFonts.display,
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        color: isToday && !isSelected ? t.onAccent : ink.withValues(alpha: inMonth || isSelected ? 1 : 0.6),
                      ),
                    ),
                  ),
                  const SizedBox(height: 2),
                  SizedBox(
                    height: 16,
                    child: weather == null
                        ? null
                        : Opacity(
                            opacity: info?.weather == null ? 0.7 : 1,
                            child: Icon(
                              _weatherIcon(weather.condition, weather.rainfall),
                              size: 15,
                              color: isSelected ? t.onPrimary : t.muted,
                            ),
                          ),
                  ),
                  const Spacer(),
                  if (count > 0 && simple)
                    // Plain counts instead of dots: done (check) and still to do (clock), each with its number.
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 3),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          if (count - done > 0) _CountPill(icon: Icons.schedule, value: count - done, done: false, selected: isSelected),
                          if (done > 0) _CountPill(icon: Icons.check, value: done, done: true, selected: isSelected),
                        ],
                      ),
                    )
                  else if (count > 0)
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        for (var i = 0; i < (count > 4 ? 4 : count); i++)
                          Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 1),
                            child: _Dot(done: i < done, selected: isSelected),
                          ),
                      ],
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Simple look of a day: an icon and a number (check = done, clock = still to do or late).
class _CountPill extends StatelessWidget {
  const _CountPill({required this.icon, required this.value, required this.done, required this.selected});

  final IconData icon;
  final int value;
  final bool done, selected;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final bg = selected ? t.onPrimary : (done ? t.green1 : t.warnBg);
    final fg = selected ? t.primary : (done ? t.accent : t.warnInk);
    return Container(
      margin: const EdgeInsets.only(top: 2),
      padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 1),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(8)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(icon, size: 12, color: fg),
          const SizedBox(width: 2),
          Text('$value', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: fg)),
        ],
      ),
    );
  }
}

/// Filled = done, ring = waiting or missed.
class _Dot extends StatelessWidget {
  const _Dot({required this.done, required this.selected});

  final bool done, selected;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final color = selected ? t.onPrimary : (done ? t.accent : t.muted);
    return Container(
      width: 7,
      height: 7,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: done ? color : null,
        border: done ? null : Border.all(color: color, width: 1.3),
      ),
    );
  }
}

class _Legend extends StatelessWidget {
  const _Legend({required this.dot, required this.label});

  final Widget dot;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        dot,
        const SizedBox(width: 6),
        Text(label, style: TextStyle(fontSize: 12, color: context.tokens.muted)),
      ],
    );
  }
}

class _DayDetail extends StatelessWidget {
  const _DayDetail({required this.date, required this.today, required this.info, required this.loading});

  final DateTime date, today;
  final _DayInfo info;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final nothing = info.tasks.isEmpty && info.milestones.isEmpty && info.entries.isEmpty;

    return AppCard(
      appear: false,
      child: SmoothSwitch(
        child: KeyedSubtree(
          key: ValueKey('${_iso(date)}|$loading|${info.count}|${info.entries.length}'),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(_relative(date, today), style: TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: t.accent)),
              Text(_dayTitle(date), style: text.titleMedium?.copyWith(fontFamily: AppFonts.display, fontWeight: FontWeight.w700)),
              const SizedBox(height: 12),
              _DayWeather(date: date, today: today, log: info.weather, forecast: info.forecast, loading: loading),
              if (info.tasks.isNotEmpty || info.milestones.isNotEmpty) ...[
                const SizedBox(height: 16),
                _SectionTitle('งานฟาร์ม'),
                for (final (i, task) in info.tasks.indexed) ...[
                  if (i > 0) Divider(height: 1, color: t.border),
                  _TaskRow(task: task, today: today),
                ],
                for (final (i, m) in info.milestones.indexed) ...[
                  if (i > 0 || info.tasks.isNotEmpty) Divider(height: 1, color: t.border),
                  _MilestoneRow(milestone: m),
                ],
              ],
              if (info.entries.isNotEmpty) ...[
                const SizedBox(height: 16),
                _SectionTitle('เงินเข้าออก'),
                _DayMoney(entries: info.entries),
              ],
              if (nothing && !loading) ...[
                const SizedBox(height: 16),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 20),
                  decoration: BoxDecoration(
                    borderRadius: const BorderRadius.all(Radius.circular(18)),
                    border: Border.all(color: t.border),
                  ),
                  child: Column(
                    children: [
                      Container(
                        width: 48,
                        height: 48,
                        decoration: BoxDecoration(color: t.green1, shape: BoxShape.circle),
                        child: Icon(Icons.spa_outlined, color: t.accent),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        'ไม่มีบันทึกงานหรือเงินในวันนี้',
                        style: TextStyle(fontFamily: AppFonts.display, fontSize: 16, fontWeight: FontWeight.w700, color: t.ink),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        date.isAfter(today) ? 'วันที่ยังไม่ถึง เพิ่มงานล่วงหน้าได้ที่แท็บกิจกรรม' : 'ถ้าวันนั้นทำอะไรไป บันทึกย้อนหลังได้ที่แท็บกิจกรรม',
                        textAlign: TextAlign.center,
                        style: text.bodySmall,
                      ),
                    ],
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _SectionTitle extends StatelessWidget {
  const _SectionTitle(this.label);

  final String label;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 4),
      child: Text(label, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: context.tokens.muted)),
    );
  }
}

class _DayWeather extends StatelessWidget {
  const _DayWeather({required this.date, required this.today, required this.log, required this.forecast, required this.loading});

  final DateTime date, today;
  final WeatherInfo? log, forecast;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final weather = log ?? forecast;
    if (weather == null) {
      return Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        decoration: BoxDecoration(color: t.track, borderRadius: const BorderRadius.all(Radius.circular(18))),
        child: Row(
          children: [
            Icon(Icons.cloud_outlined, size: 18, color: t.muted),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                loading
                    ? 'กำลังโหลดสภาพอากาศ…'
                    : date.isBefore(today)
                    ? 'ไม่มีบันทึกอากาศของวันนี้ (ระบบบันทึกย้อนหลังทุกคืน)'
                    : 'ยังไม่มีพยากรณ์ถึงวันนี้',
                style: TextStyle(fontSize: 14, color: t.muted),
              ),
            ),
          ],
        ),
      );
    }
    final rain = weather.rainfall.toStringAsFixed(weather.rainfall == weather.rainfall.roundToDouble() ? 0 : 1);
    return Semantics(
      label: 'สภาพอากาศ ${weather.condition} สูงสุด ${weather.tempMax.round()} ต่ำสุด ${weather.tempMin.round()} องศา '
          'ฝน $rain มิลลิเมตร ความชื้น ${weather.humidity.round()} เปอร์เซ็นต์ ${log != null ? 'บันทึกย้อนหลัง' : 'พยากรณ์'}',
      excludeSemantics: true,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        decoration: BoxDecoration(color: t.track, borderRadius: const BorderRadius.all(Radius.circular(18))),
        child: Row(
          children: [
            Container(
              width: 52,
              height: 52,
              decoration: BoxDecoration(color: t.surface, shape: BoxShape.circle, boxShadow: t.shadowSm),
              child: Icon(_weatherIcon(weather.condition, weather.rainfall), size: 26, color: t.accent),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.baseline,
                    textBaseline: TextBaseline.alphabetic,
                    children: [
                      Text(
                        '${weather.tempMax.round()}°',
                        style: TextStyle(
                          fontFamily: AppFonts.display,
                          fontSize: 32,
                          fontWeight: FontWeight.w700,
                          height: 1,
                          letterSpacing: -1,
                          color: t.ink,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Text('ต่ำสุด ${weather.tempMin.round()}°', style: TextStyle(fontSize: 13, color: t.muted)),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(weather.condition, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: t.ink)),
                  Text(
                    'ฝน $rain มม. · ชื้น ${weather.humidity.round()}% · ${log != null ? 'บันทึกย้อนหลัง' : 'พยากรณ์'}',
                    style: TextStyle(fontSize: 13, color: t.muted),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _KindIcon extends StatelessWidget {
  const _KindIcon(this.kind);

  final _Kind kind;

  @override
  Widget build(BuildContext context) {
    final (bg, ink) = _toneColors(context.tokens, kind.tone);
    return Container(
      width: 38,
      height: 38,
      decoration: BoxDecoration(color: bg, borderRadius: AppRadius.tile),
      child: Icon(kind.icon, size: 19, color: ink),
    );
  }
}

class _Badge extends StatelessWidget {
  const _Badge(this.label, this.bg, this.ink);

  final String label;
  final Color bg, ink;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(color: bg, borderRadius: const BorderRadius.all(Radius.circular(10))),
      child: Text(label, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: ink)),
    );
  }
}

class _TaskRow extends StatelessWidget {
  const _TaskRow({required this.task, required this.today});

  final TaskItem task;
  final DateTime today;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final kind = _kindOf(task.kind);
    final missed = !task.isCompleted && task.status == 'pending' && _day(task.dueDate).isBefore(today);
    final (label, bg, ink) = task.isCompleted
        ? ('ทำแล้ว', t.green1, t.accent)
        : task.status == 'in_progress'
        ? ('กำลังทำ', t.sand, t.sandInk)
        : missed
        ? ('ค้าง', t.warnBg, t.low)
        : ('รอทำ', t.track, t.muted);
    final where = [
      kind.label,
      if (task.tableNumber != null) 'โต๊ะ ${task.tableNumber}',
      if (task.cropName != null && task.cropName!.isNotEmpty) task.cropName!,
    ].join(' · ');

    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 10),
      child: Row(
        children: [
          _KindIcon(kind),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                task.titleMasked
                    ? MaskedText(task.title)
                    : Text(
                        task.title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: t.ink),
                      ),
                Text(where, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 13, color: t.muted)),
              ],
            ),
          ),
          const SizedBox(width: 8),
          _Badge(label, bg, ink),
        ],
      ),
    );
  }
}

class _MilestoneRow extends StatelessWidget {
  const _MilestoneRow({required this.milestone});

  final _Milestone milestone;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final cycle = milestone.cycle;
    final kg = milestone.kind == 'harvest' && cycle.harvestQuantityKg != null ? ' · ${cycle.harvestQuantityKg!.toStringAsFixed(1)} กก.' : '';
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 10),
      child: Row(
        children: [
          _KindIcon(_kindOf(milestone.kind)),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${milestone.label} ${cycle.cropTypeName}',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: t.ink),
                ),
                Text(
                  'โต๊ะ ${cycle.tableNumber} · รอบ ${cycle.cycleCode}$kg',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 13, color: t.muted),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          _Badge('รอบปลูก', t.track, t.muted),
        ],
      ),
    );
  }
}

double _sum(Iterable<FinanceEntry> entries, bool income) =>
    entries.where((e) => e.isIncome == income).fold(0.0, (total, e) => total + (e.value ?? 0));

class _MoneyTile extends StatelessWidget {
  const _MoneyTile({required this.label, required this.amount, required this.masked, this.accent = false});

  final String label;
  final double amount;
  final bool masked, accent;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final style = TextStyle(fontFamily: AppFonts.display, fontSize: 18, fontWeight: FontWeight.w700, color: accent ? t.accent : t.ink);
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(color: t.track, borderRadius: AppRadius.tile),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label, style: TextStyle(fontSize: 12, color: t.muted)),
            masked ? MaskedAmount(style: style) : Text('${formatBaht(amount)} ฿', style: style),
          ],
        ),
      ),
    );
  }
}

class _DayMoney extends StatelessWidget {
  const _DayMoney({required this.entries});

  final List<FinanceEntry> entries;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final masked = entries.any((e) => e.isMasked);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            _MoneyTile(label: 'รายรับ', amount: _sum(entries, true), masked: masked, accent: true),
            const SizedBox(width: 8),
            _MoneyTile(label: 'รายจ่าย', amount: _sum(entries, false), masked: masked),
          ],
        ),
        const SizedBox(height: 4),
        for (final (i, e) in entries.indexed) ...[
          if (i > 0) Divider(height: 1, color: t.border),
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        financeCategoryLabels[e.category] ?? e.category,
                        style: TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: t.ink),
                      ),
                      if (e.description != null)
                        e.isMasked
                            ? MaskedText(e.description!)
                            : Text(
                                e.description!,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(fontSize: 13, color: t.muted),
                              ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                () {
                  final style = TextStyle(
                    fontFamily: AppFonts.display,
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                    color: e.isIncome ? t.accent : t.ink,
                  );
                  return e.isMasked || e.value == null
                      ? MaskedAmount(style: style)
                      : Text('${e.isIncome ? '+' : '−'}${formatBaht(e.value!)} ฿', style: style);
                }(),
              ],
            ),
          ),
        ],
      ],
    );
  }
}

class _MonthSummary extends StatelessWidget {
  const _MonthSummary({
    required this.month,
    required this.today,
    required this.tasks,
    required this.weather,
    required this.entries,
    required this.loading,
  });

  final DateTime month, today;
  final List<TaskItem> tasks;
  final List<WeatherInfo> weather;
  final List<FinanceEntry> entries;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final prefix = '${month.year.toString().padLeft(4, '0')}-${month.month.toString().padLeft(2, '0')}';
    final todayIso = _iso(today);
    final inMonth = tasks.where((x) => x.dueDate.startsWith(prefix)).toList();
    final logs = weather.where((x) => x.date.startsWith(prefix)).toList();
    final money = entries.where((x) => x.entryDate.startsWith(prefix)).toList();
    final done = inMonth.where((x) => x.isCompleted).length;
    final missed = inMonth.where((x) => x.status == 'pending' && x.dueDate.compareTo(todayIso) < 0).length;
    final harvests = inMonth.where((x) => x.kind == 'harvest' && x.isCompleted).length;
    final inputs = inMonth.where((x) => (x.kind == 'fertilize' || x.kind == 'spray') && x.isCompleted).length;
    final rainDays = logs.where((x) => x.rainfall >= _rainMm).length;
    final rainTotal = logs.fold(0.0, (total, x) => total + x.rainfall);
    final avgMax = logs.isEmpty ? null : logs.fold(0.0, (total, x) => total + x.tempMax) / logs.length;
    final avgMin = logs.isEmpty ? null : logs.fold(0.0, (total, x) => total + x.tempMin) / logs.length;
    final monthDays = DateTime(month.year, month.month + 1, 0).day;
    final masked = money.any((e) => e.isMasked);

    final rows = <(String, String, String?)>[
      ('งานที่ทำแล้ว', '$done จาก ${inMonth.length} งาน', missed > 0 ? 'ค้าง $missed' : null),
      ('เก็บเกี่ยว', '$harvests ครั้ง', null),
      ('ให้ปุ๋ย / พ่นยา', '$inputs ครั้ง', null),
      ('วันฝนตก', logs.isEmpty ? 'ไม่มีบันทึก' : '$rainDays วัน · ${rainTotal.toStringAsFixed(1)} มม.', null),
      ('อุณหภูมิเฉลี่ย', avgMax == null ? 'ไม่มีบันทึก' : '${avgMax.round()}° / ${avgMin!.round()}°', null),
    ];

    return AppCard(
      appear: false,
      child: AnimatedOpacity(
        opacity: loading ? 0.55 : 1,
        duration: Motion.of(context, Motion.quick),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'สรุปเดือน${_monthsLong[month.month - 1]}',
              style: TextStyle(fontFamily: AppFonts.display, fontSize: 18, fontWeight: FontWeight.w700, color: t.ink),
            ),
            const SizedBox(height: 6),
            for (final (i, (label, value, note)) in rows.indexed) ...[
              if (i > 0) Divider(height: 1, color: t.border),
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 9),
                child: Row(
                  children: [
                    Expanded(child: Text(label, style: TextStyle(fontSize: 14, color: t.muted))),
                    Text(value, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: t.ink)),
                    if (note != null)
                      Text(' · $note', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: t.low)),
                  ],
                ),
              ),
            ],
            const SizedBox(height: 8),
            Row(
              children: [
                _MoneyTile(label: 'รายรับ', amount: _sum(money, true), masked: masked, accent: true),
                const SizedBox(width: 8),
                _MoneyTile(label: 'รายจ่าย', amount: _sum(money, false), masked: masked),
              ],
            ),
            const SizedBox(height: 10),
            Text(
              'มีบันทึกอากาศ ${logs.length} จาก $monthDays วัน · รายการเงิน ${money.length} รายการ',
              style: TextStyle(fontSize: 12, color: t.muted),
            ),
          ],
        ),
      ),
    );
  }
}
