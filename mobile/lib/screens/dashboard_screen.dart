import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/crop_cycle.dart';
import '../models/customer.dart';
import '../models/farm_option.dart';
import '../models/task_item.dart';
import '../models/weather.dart';
import '../providers/auth_provider.dart';
import '../services/api_service.dart';
import '../theme/app_theme.dart';
import '../widgets/app_ui.dart';
import '../widgets/weather_hero.dart';
import 'crop_cycle_detail_screen.dart';

/// Home: bento overview (docs/ui-mockups/MixModern.dc.html).
class DashboardScreen extends StatefulWidget {
  const DashboardScreen({super.key});

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen> {
  bool _isLoading = true;
  String? _error;
  List<CropCycle> _cycles = [];
  List<FarmOption> _tables = [];
  List<TaskItem> _tasks = [];
  List<WeatherInfo> _forecast = [];
  RevenueSummary? _revenue;
  String? _weatherError;

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      final results = await Future.wait([ApiService.getCropCycles(), ApiService.getTables(), ApiService.getTasks()]);
      _cycles = results[0] as List<CropCycle>;
      _tables = results[1] as List<FarmOption>;
      _tasks = results[2] as List<TaskItem>;
    } catch (e) {
      _error = 'โหลดข้อมูลไม่สำเร็จ ตรวจการเชื่อมต่อเซิร์ฟเวอร์';
    }
    try {
      final now = DateTime.now();
      _revenue = await ApiService.getCustomerRevenue(DateTime(now.year, now.month, 1), now);
    } catch (e) {
      _revenue = null;
    }
    // Weather has its own failure state so the rest of the page still shows.
    try {
      _forecast = await ApiService.getWeatherForecast();
      _weatherError = null;
    } catch (e) {
      _forecast = [];
      _weatherError = 'โหลดพยากรณ์อากาศไม่สำเร็จ';
    }
    if (mounted) setState(() => _isLoading = false);
  }

  @override
  Widget build(BuildContext context) {
    final auth = Provider.of<AuthProvider>(context);
    final t = context.tokens;
    final text = Theme.of(context).textTheme;

    // Newest first, cycles still on a table before finished ones.
    final recent = [..._cycles]
      ..sort((a, b) {
        if (a.isActive != b.isActive) return a.isActive ? -1 : 1;
        return b.nurseryStart.compareTo(a.nurseryStart);
      });

    // SafeArea keeps scrolled cards from running under the status bar (no app bar on this tab).
    return SafeArea(
      bottom: false,
      child: RefreshIndicator(
        onRefresh: _loadData,
        color: t.primary,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
          children: [
            _Header(username: auth.user?.username, isDeveloper: auth.isDeveloper),
            const SizedBox(height: 16),
            if (_isLoading)
              const Padding(
                padding: EdgeInsets.all(48),
                child: Center(child: CircularProgressIndicator()),
              )
            else ...[
              WeatherHero(forecast: _forecast, error: _weatherError),
              const SizedBox(height: 12),
              if (_error != null) ...[
                ErrorCard(message: _error!, onRetry: _loadData),
                const SizedBox(height: 12),
              ] else ...[
                _TablesCard(cycles: _cycles, tableCount: _tables.length),
                const SizedBox(height: 12),
                IntrinsicHeight(
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Expanded(child: _TodayTasksCard(tasks: _tasks)),
                      const SizedBox(width: 12),
                      Expanded(
                        child: _RevenueCard(revenue: _revenue, isDeveloper: auth.isDeveloper),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 20),
                Text('รอบการผลิตล่าสุด', style: text.titleLarge?.copyWith(fontSize: 18)),
                const SizedBox(height: 10),
                if (recent.isEmpty)
                  Text('ยังไม่มีรอบการผลิต', style: text.bodySmall)
                else
                  AppCard(
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    child: Column(
                      children: [
                        for (final (i, cycle) in recent.take(4).indexed) ...[
                          if (i > 0) const Divider(indent: 66),
                          _CycleRow(cycle: cycle, onChanged: _loadData),
                        ],
                      ],
                    ),
                  ),
              ],
            ],
          ],
        ),
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.username, required this.isDeveloper});

  final String? username;
  final bool isDeveloper;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final hour = DateTime.now().hour;
    final greeting = hour < 12 ? 'สวัสดีตอนเช้า' : (hour < 17 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนเย็น');
    final initial = (username == null || username!.isEmpty) ? 'บ' : username!.characters.first.toUpperCase();
    return Row(
      children: [
        CircleAvatar(
          radius: 22,
          backgroundColor: t.primary,
          child: Text(
            initial,
            style: TextStyle(fontFamily: AppFonts.display, fontWeight: FontWeight.w700, color: t.onPrimary),
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(greeting, style: text.bodySmall),
              Text('บ้านผักสดฟาร์ม', style: text.headlineSmall),
            ],
          ),
        ),
        if (isDeveloper)
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
            decoration: BoxDecoration(color: t.warnBg, borderRadius: AppRadius.pill),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.lock_outline, size: 14, color: t.warnInk),
                const SizedBox(width: 4),
                Text(
                  'นักพัฒนา',
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: t.warnInk),
                ),
              ],
            ),
          ),
      ],
    );
  }
}

/// Ready tables + stage proportion bar. Each table counts once, at its most advanced active stage.
class _TablesCard extends StatelessWidget {
  const _TablesCard({required this.cycles, required this.tableCount});

  final List<CropCycle> cycles;
  final int tableCount;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;

    final byTable = stagesByTable(cycles.map((c) => (tableId: c.tableId, status: c.status)));
    final total = tableCount > 0 ? tableCount : byTable.length;
    int count(CycleStage s) => byTable.values.where((v) => v == s).length;
    final counts = {
      CycleStage.nursery: count(CycleStage.nursery),
      CycleStage.bushed: count(CycleStage.bushed),
      CycleStage.ready: count(CycleStage.ready),
      CycleStage.empty: (total - byTable.length).clamp(0, total),
    };
    const labels = stageLabels;

    return AppCard(
      padding: const EdgeInsets.all(18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(Icons.grass_outlined, size: 20, color: t.accent),
              const SizedBox(width: 6),
              Text('พร้อมเก็บเกี่ยว', style: text.titleMedium),
            ],
          ),
          const SizedBox(height: 6),
          Text.rich(
            TextSpan(
              children: [
                TextSpan(
                  text: '${counts[CycleStage.ready]}',
                  style: TextStyle(
                    fontFamily: AppFonts.display,
                    fontSize: 52,
                    fontWeight: FontWeight.w700,
                    letterSpacing: -1.5,
                    height: 1,
                    color: t.accent,
                  ),
                ),
                TextSpan(
                  text: ' / $total โต๊ะ',
                  style: TextStyle(fontSize: 15, color: t.muted),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          if (total > 0)
            Semantics(
              label: counts.entries.map((e) => '${labels[e.key]} ${e.value} โต๊ะ').join(', '),
              excludeSemantics: true,
              child: SizedBox(
                height: 12,
                child: Row(
                  children: [
                    for (final e in counts.entries.where((e) => e.value > 0)) ...[
                      Expanded(
                        flex: e.value,
                        child: Container(
                          margin: const EdgeInsets.symmetric(horizontal: 1.5),
                          decoration: BoxDecoration(color: stageColor(t, e.key), borderRadius: BorderRadius.circular(6)),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 14,
            runSpacing: 6,
            children: [
              for (final e in counts.entries)
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 10,
                      height: 10,
                      decoration: BoxDecoration(
                        color: stageColor(t, e.key),
                        borderRadius: BorderRadius.circular(3),
                        border: e.key == CycleStage.empty ? Border.all(color: t.muted) : null,
                      ),
                    ),
                    const SizedBox(width: 5),
                    Text('${labels[e.key]} ${e.value}', style: text.bodySmall),
                  ],
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class _TodayTasksCard extends StatelessWidget {
  const _TodayTasksCard({required this.tasks});

  final List<TaskItem> tasks;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final now = DateTime.now();
    final todayKey =
        '${now.year.toString().padLeft(4, '0')}-${now.month.toString().padLeft(2, '0')}-${now.day.toString().padLeft(2, '0')}';
    final today = tasks.where((x) => x.dueDate.startsWith(todayKey)).toList();
    final done = today.where((x) => x.isCompleted).length;
    final overdue = tasks.where((x) => !x.isCompleted && x.dueDate.compareTo(todayKey) < 0).length;

    return AppCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('งานวันนี้', style: text.titleMedium),
          const SizedBox(height: 10),
          ProgressRing(
            value: today.isEmpty ? 0 : done / today.length,
            semanticLabel: 'งานวันนี้เสร็จ $done จาก ${today.length}',
            child: Text(
              '$done/${today.length}',
              style: TextStyle(fontFamily: AppFonts.display, fontSize: 17, fontWeight: FontWeight.w700, color: t.ink),
            ),
          ),
          const SizedBox(height: 10),
          Text(
            today.isEmpty ? 'ไม่มีงานวันนี้' : (done == today.length ? 'เสร็จครบแล้ว' : 'เหลือ ${today.length - done} งาน'),
            style: text.bodySmall,
          ),
          if (overdue > 0)
            Text(
              'ค้าง $overdue งาน',
              style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: t.low),
            ),
        ],
      ),
    );
  }
}

class _RevenueCard extends StatelessWidget {
  const _RevenueCard({required this.revenue, required this.isDeveloper});

  final RevenueSummary? revenue; // null = failed to load
  final bool isDeveloper;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final r = revenue;
    // Trust the API's is_masked; the role check only covers a failed load for a developer.
    final masked = r == null ? isDeveloper : r.isMasked;
    final amountStyle = TextStyle(
      fontFamily: AppFonts.display,
      fontSize: 28,
      fontWeight: FontWeight.w700,
      letterSpacing: -0.5,
      color: t.accent,
    );

    return AppCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('รายได้เดือนนี้', style: text.titleMedium),
          const SizedBox(height: 10),
          Container(
            width: 38,
            height: 38,
            decoration: BoxDecoration(color: t.green1, borderRadius: AppRadius.tile),
            child: Icon(Icons.payments_outlined, color: t.accent, size: 22),
          ),
          const Spacer(),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: masked
                ? MaskedAmount(style: amountStyle)
                : Text(r == null ? '-' : '฿${formatBaht(r.total!)}', style: amountStyle),
          ),
          Text(
            masked
                ? 'ปิดไว้สำหรับนักพัฒนา'
                : r == null
                ? 'โหลดไม่สำเร็จ'
                : 'จากลูกค้า ${r.customerCount} ราย',
            style: text.bodySmall,
          ),
        ],
      ),
    );
  }
}

class _CycleRow extends StatelessWidget {
  const _CycleRow({required this.cycle, required this.onChanged});

  final CropCycle cycle;
  final Future<void> Function() onChanged;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    return InkWell(
      onTap: () async {
        await Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => CropCycleDetailScreen(cycle: cycle)));
        await onChanged();
      },
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        child: Row(
          children: [
            Container(
              width: 38,
              height: 38,
              decoration: BoxDecoration(color: t.green1, borderRadius: AppRadius.tile),
              child: Icon(Icons.grass_outlined, color: t.accent, size: 22),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '${cycle.cropTypeName.isEmpty ? 'รอบ' : cycle.cropTypeName} · ${cycle.cycleCode}',
                    style: text.titleMedium,
                  ),
                  Text('โต๊ะ ${cycle.tableNumber} · เริ่มเพาะ ${shortThaiDate(cycle.nurseryStart)}', style: text.bodySmall),
                ],
              ),
            ),
            const SizedBox(width: 8),
            StatusBadge(status: cycle.status),
          ],
        ),
      ),
    );
  }
}
