import 'package:flutter/material.dart';

import '../models/weather.dart';
import '../services/api_service.dart';
import '../theme/app_theme.dart';
import '../widgets/app_ui.dart';
import '../widgets/weather_hero.dart';

const _thaiWeekdaysLong = ['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสฯ', 'ศุกร์', 'เสาร์', 'อาทิตย์'];

class WeatherScreen extends StatefulWidget {
  const WeatherScreen({super.key});

  @override
  State<WeatherScreen> createState() => _WeatherScreenState();
}

class _WeatherScreenState extends State<WeatherScreen> {
  bool _isLoading = true;
  bool _isSyncing = false;
  List<WeatherInfo> _forecast = [];
  List<WeatherInfo> _history = [];
  String? _forecastError;
  String? _historyError;
  DateTime? _startDate;
  DateTime? _endDate;

  @override
  void initState() {
    super.initState();
    _loadWeather();
  }

  void _snack(String message) {
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
  }

  Future<void> _syncYesterday() async {
    if (_isSyncing) return;
    setState(() => _isSyncing = true);
    try {
      final result = await ApiService.syncYesterdayWeather();
      await _loadWeather();
      _snack(result['message']?.toString() ?? 'ซิงก์ข้อมูลเมื่อวานสำเร็จ');
    } catch (e) {
      _snack('ซิงก์ไม่สำเร็จ: ${e.toString().replaceFirst('Exception: ', '')}');
    } finally {
      if (mounted) setState(() => _isSyncing = false);
    }
  }

  Future<void> _loadWeather() async {
    if (mounted) {
      setState(() {
        _isLoading = true;
        _forecastError = null;
        _historyError = null;
      });
    }

    final results = await Future.wait([
      ApiService.getWeatherForecast().then<Object?>((value) => value).catchError((Object error) => error),
      ApiService.getWeatherHistory().then<Object?>((value) => value).catchError((Object error) => error),
    ]);

    final forecastResult = results[0];
    if (forecastResult is List<WeatherInfo>) {
      _forecast = forecastResult;
    } else {
      _forecast = [];
      _forecastError = _weatherErrorText(forecastResult);
    }

    final historyResult = results[1];
    if (historyResult is List<WeatherInfo>) {
      _history = List<WeatherInfo>.from(historyResult)..sort((a, b) => b.date.compareTo(a.date));
    } else {
      _history = [];
      _historyError = _weatherErrorText(historyResult);
    }

    if (mounted) setState(() => _isLoading = false);
  }

  String _weatherErrorText(Object? error) {
    final message = error.toString().replaceFirst('Exception: ', '');
    if (message.contains('SocketException') || message.contains('Failed host lookup')) {
      return 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ตรวจที่อยู่เซิร์ฟเวอร์ในหน้าตั้งค่า';
    }
    if (message.contains('TimeoutException')) return 'เซิร์ฟเวอร์ไม่ตอบภายในเวลาที่กำหนด';
    return message;
  }

  List<WeatherInfo> get _filteredHistory {
    DateTime? day(DateTime? d) => d == null ? null : DateTime(d.year, d.month, d.day);
    final start = day(_startDate);
    final end = day(_endDate);
    return _history.where((item) {
      final parsed = DateTime.tryParse(item.date);
      if (parsed == null) return false;
      final date = DateTime(parsed.year, parsed.month, parsed.day);
      if (start != null && date.isBefore(start)) return false;
      if (end != null && date.isAfter(end)) return false;
      return true;
    }).toList();
  }

  Future<void> _selectDate({required bool isStart}) async {
    final current = isStart ? _startDate : _endDate;
    final picked = await showDatePicker(
      context: context,
      initialDate: current ?? DateTime.now(),
      firstDate: DateTime(2024),
      lastDate: DateTime(2035),
    );
    if (picked == null) return;
    setState(() => isStart ? _startDate = picked : _endDate = picked);
  }

  String _dateLabel(DateTime? d, String fallback) => d == null ? fallback : shortThaiDate(d.toIso8601String().substring(0, 10));

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final history = _filteredHistory;
    final filtered = _startDate != null || _endDate != null;

    if (_isLoading) return const Center(child: CircularProgressIndicator());

    return RefreshIndicator(
      onRefresh: _loadWeather,
      color: t.primary,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
        children: [
          WeatherHero(forecast: _forecast, error: _forecastError),
          if (_forecastError != null) ...[
            const SizedBox(height: 8),
            Align(
              alignment: Alignment.centerLeft,
              child: OutlinedButton.icon(
                onPressed: _loadWeather,
                icon: const Icon(Icons.refresh),
                label: const Text('ลองอีกครั้ง'),
              ),
            ),
          ],
          if (_forecast.length > 1) ...[
            const SizedBox(height: 20),
            Text('พยากรณ์ล่วงหน้า', style: text.titleLarge?.copyWith(fontSize: 18)),
            const SizedBox(height: 10),
            AppCard(
              padding: const EdgeInsets.symmetric(vertical: 4),
              child: Column(
                children: [
                  for (final (i, day) in _forecast.skip(1).indexed) ...[
                    if (i > 0) const Divider(indent: 16, endIndent: 16),
                    _DayRow(day: day, label: _weekdayName(day.date)),
                  ],
                ],
              ),
            ),
          ],
          const SizedBox(height: 22),
          Row(
            children: [
              Expanded(child: Text('บันทึกย้อนหลัง', style: text.titleLarge?.copyWith(fontSize: 18))),
              OutlinedButton.icon(
                onPressed: _isSyncing ? null : _syncYesterday,
                icon: _isSyncing
                    ? const SizedBox.square(dimension: 16, child: CircularProgressIndicator(strokeWidth: 2))
                    : const Icon(Icons.sync, size: 18),
                label: const Text('ดึงข้อมูลเมื่อวาน'),
                style: OutlinedButton.styleFrom(
                  minimumSize: const Size(44, 44),
                  padding: const EdgeInsets.symmetric(horizontal: 14),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: () => _selectDate(isStart: true),
                  icon: const Icon(Icons.calendar_today_outlined, size: 18),
                  label: Text(_dateLabel(_startDate, 'ตั้งแต่')),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: () => _selectDate(isStart: false),
                  icon: const Icon(Icons.calendar_today_outlined, size: 18),
                  label: Text(_dateLabel(_endDate, 'ถึง')),
                ),
              ),
              if (filtered) ...[
                const SizedBox(width: 4),
                IconButton(
                  tooltip: 'ล้างช่วงวันที่',
                  onPressed: () => setState(() {
                    _startDate = null;
                    _endDate = null;
                  }),
                  icon: Icon(Icons.close, color: t.muted),
                ),
              ],
            ],
          ),
          const SizedBox(height: 10),
          if (_historyError != null)
            ErrorCard(message: _historyError!, onRetry: _loadWeather)
          else if (history.isEmpty)
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                color: t.surface,
                borderRadius: AppRadius.card,
                border: Border.all(color: t.border),
              ),
              child: Text(
                filtered ? 'ไม่มีข้อมูลในช่วงวันที่เลือก' : 'ยังไม่มีบันทึกย้อนหลัง',
                style: text.bodyMedium?.copyWith(color: t.muted),
                textAlign: TextAlign.center,
              ),
            )
          else
            AppCard(
              padding: const EdgeInsets.symmetric(vertical: 4),
              child: Column(
                children: [
                  for (final (i, day) in history.indexed) ...[
                    if (i > 0) const Divider(indent: 16, endIndent: 16),
                    _DayRow(day: day, label: shortThaiDate(day.date)),
                  ],
                ],
              ),
            ),
        ],
      ),
    );
  }

  static String _weekdayName(String iso) {
    final d = DateTime.tryParse(iso);
    return d == null ? iso : '${_thaiWeekdaysLong[d.weekday - 1]} ${d.day}';
  }
}

/// One day: label + condition, rain/humidity, max/min temperature.
class _DayRow extends StatelessWidget {
  const _DayRow({required this.day, required this.label});

  final WeatherInfo day;
  final String label;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final rainy = day.rainfall >= 1;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label, style: text.titleMedium),
                Text(day.condition, style: text.bodySmall),
              ],
            ),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(Icons.water_drop_outlined, size: 14, color: rainy ? t.accent : t.muted),
                  const SizedBox(width: 2),
                  Text(
                    '${day.rainfall.toStringAsFixed(1)} มม.',
                    style: TextStyle(fontSize: 12, color: rainy ? t.accent : t.muted, fontWeight: rainy ? FontWeight.w600 : null),
                  ),
                ],
              ),
              Text('ชื้น ${day.humidity.round()}%', style: TextStyle(fontSize: 12, color: t.muted)),
            ],
          ),
          const SizedBox(width: 14),
          SizedBox(
            width: 64,
            child: Text.rich(
              TextSpan(
                children: [
                  TextSpan(
                    text: '${day.tempMax.round()}°',
                    style: TextStyle(fontFamily: AppFonts.display, fontSize: 18, fontWeight: FontWeight.w700, color: t.ink),
                  ),
                  TextSpan(
                    text: ' ${day.tempMin.round()}°',
                    style: TextStyle(fontSize: 13, color: t.muted),
                  ),
                ],
              ),
              textAlign: TextAlign.end,
            ),
          ),
        ],
      ),
    );
  }
}
