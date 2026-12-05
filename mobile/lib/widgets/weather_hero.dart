import 'dart:ui' show ImageFilter;

import 'package:flutter/material.dart';

import '../models/weather.dart';
import '../theme/app_theme.dart';

const _thaiWeekdays = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'];

/// The only glass surface in the app (guide §1.4).
class WeatherHero extends StatelessWidget {
  const WeatherHero({super.key, required this.forecast, required this.error});

  final List<WeatherInfo> forecast;
  final String? error;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    const white = Colors.white;
    final today = forecast.isEmpty ? null : forecast.first;
    final tomorrow = forecast.length > 1 ? forecast[1] : null;
    final upcoming = forecast.skip(1).take(5).toList();

    // RepaintBoundary: the blur is costly, so keep it from repainting when nearby widgets animate.
    return RepaintBoundary(
      child: Container(
        decoration: BoxDecoration(color: t.heroBg, borderRadius: AppRadius.hero, boxShadow: t.shadow),
        clipBehavior: Clip.antiAlias,
        child: Stack(
          children: [
            Positioned(top: -40, right: -30, child: _circle(150, t.heroC1)),
            Positioned(bottom: -50, left: -40, child: _circle(160, t.heroC2)),
            Padding(
              padding: const EdgeInsets.all(12),
              child: ClipRRect(
                borderRadius: const BorderRadius.all(Radius.circular(22)),
                child: BackdropFilter(
                  filter: ImageFilter.blur(sigmaX: 18, sigmaY: 18),
                  child: Container(
                    decoration: BoxDecoration(
                      color: t.glassBg,
                      borderRadius: const BorderRadius.all(Radius.circular(22)),
                      border: Border.all(color: t.glassBorder),
                    ),
                    child: today == null
                        ? Padding(
                            padding: const EdgeInsets.all(20),
                            child: Row(
                              children: [
                                const Icon(Icons.cloud_off_outlined, color: white),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(error ?? 'ยังไม่มีข้อมูลพยากรณ์', style: const TextStyle(color: white)),
                                ),
                              ],
                            ),
                          )
                        : Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Padding(
                                padding: const EdgeInsets.fromLTRB(18, 16, 18, 12),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      'วันนี้ · ${today.condition}',
                                      style: const TextStyle(color: white, fontSize: 14, fontWeight: FontWeight.w500),
                                    ),
                                    const SizedBox(height: 4),
                                    Row(
                                      crossAxisAlignment: CrossAxisAlignment.end,
                                      children: [
                                        Text(
                                          '${today.tempMax.round()}°',
                                          style: const TextStyle(
                                            fontFamily: AppFonts.display,
                                            fontSize: 64,
                                            fontWeight: FontWeight.w700,
                                            letterSpacing: -2,
                                            height: 1,
                                            color: white,
                                          ),
                                        ),
                                        const SizedBox(width: 10),
                                        Padding(
                                          padding: const EdgeInsets.only(bottom: 8),
                                          child: Text(
                                            'ต่ำสุด ${today.tempMin.round()}°\nความชื้น ${today.humidity.round()}%',
                                            style: const TextStyle(color: white, fontSize: 13, height: 1.4),
                                          ),
                                        ),
                                      ],
                                    ),
                                    if (tomorrow != null && tomorrow.rainfall >= 1) ...[
                                      const SizedBox(height: 10),
                                      Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                                        decoration: BoxDecoration(color: t.chipBg, borderRadius: AppRadius.pill),
                                        child: Row(
                                          mainAxisSize: MainAxisSize.min,
                                          children: [
                                            Icon(Icons.water_drop_outlined, size: 16, color: t.chipInk),
                                            const SizedBox(width: 4),
                                            Text(
                                              'พรุ่งนี้ฝน ${tomorrow.rainfall.toStringAsFixed(1)} มม.',
                                              style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: t.chipInk),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ],
                                  ],
                                ),
                              ),
                              if (upcoming.isNotEmpty)
                                Container(
                                  color: const Color(0x33000000), // guide §6: forecast row on rgba(0,0,0,0.2)
                                  padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 8),
                                  child: Row(
                                    children: [
                                      for (final day in upcoming)
                                        Expanded(
                                          child: Column(
                                            children: [
                                              Text(
                                                _weekday(day.date),
                                                style: const TextStyle(color: white, fontSize: 12, fontWeight: FontWeight.w500),
                                              ),
                                              const SizedBox(height: 2),
                                              Text(
                                                '${day.tempMax.round()}°',
                                                style: const TextStyle(
                                                  fontFamily: AppFonts.display,
                                                  color: white,
                                                  fontSize: 17,
                                                  fontWeight: FontWeight.w700,
                                                ),
                                              ),
                                            ],
                                          ),
                                        ),
                                    ],
                                  ),
                                ),
                            ],
                          ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  static Widget _circle(double size, Color color) => Container(
    width: size,
    height: size,
    decoration: BoxDecoration(color: color, shape: BoxShape.circle),
  );

  static String _weekday(String isoDate) {
    final d = DateTime.tryParse(isoDate);
    return d == null ? '-' : _thaiWeekdays[d.weekday - 1];
  }
}
