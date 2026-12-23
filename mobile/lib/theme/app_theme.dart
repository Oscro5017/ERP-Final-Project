// Design tokens — สไตล์ C2 (เขียวไล่เฉด + ครีม, bento, glass เฉพาะการ์ดอากาศ)
// ที่มา: docs/UI_GUIDE.md  ·  mockup: docs/ui-mockups/
//
// วิธีใช้ใน main.dart:
//   theme: AppTheme.light, darkTheme: AppTheme.dark, themeMode: ThemeMode.system,
// เรียก token ใน widget:
//   final t = context.tokens;   // AppTokens
//   Container(decoration: BoxDecoration(color: t.surface, borderRadius: AppRadius.card, boxShadow: t.shadow))
//
// ฟอนต์: เพิ่ม Anuphan และ IBM Plex Sans Thai เข้า pubspec.yaml (assets/fonts/)
// ด้วยชื่อ family ตามค่าคงที่ด้านล่าง หรือใช้แพ็กเกจ google_fonts แทนก็ได้

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'display_options.dart';

class AppFonts {
  static const display = 'Anuphan';
  static const body = 'IBMPlexSansThai';
}

class AppRadius {
  static const tile = BorderRadius.all(Radius.circular(12));
  static const input = BorderRadius.all(Radius.circular(16));
  static const card = BorderRadius.all(Radius.circular(24));
  static const hero = BorderRadius.all(Radius.circular(28));
  static const pill = BorderRadius.all(Radius.circular(999));
}

@immutable
class AppTokens extends ThemeExtension<AppTokens> {
  const AppTokens({
    required this.bg,
    required this.bgGradient,
    required this.surface,
    required this.border,
    required this.ink,
    required this.muted,
    required this.primary,
    required this.onPrimary,
    required this.accent,
    required this.onAccent,
    required this.green1,
    required this.green2,
    required this.onGreen2,
    required this.track,
    required this.sand,
    required this.sandInk,
    required this.sandBar,
    required this.warnBg,
    required this.warnInk,
    required this.low,
    required this.dot,
    required this.ring,
    required this.heroBg,
    required this.heroC1,
    required this.heroC2,
    required this.glassBg,
    required this.glassBorder,
    required this.chipBg,
    required this.chipInk,
    required this.insightBg,
    required this.insightInk,
    required this.insightMuted,
    required this.pill,
    required this.pillInk,
    required this.ghostBorder,
    required this.navBg,
    required this.navIcon,
    required this.navActive,
    required this.navActiveInk,
    required this.shadow,
    required this.shadowSm,
    required this.navShadow,
    required this.sunkenFill,
    this.borderWidth = 1,
  });

  final Color bg, surface, border, ink, muted, primary, onPrimary, accent, onAccent;
  final Color green1, green2, onGreen2, track, sand, sandInk, sandBar, warnBg, warnInk, low, dot, ring;
  final Color heroBg, heroC1, heroC2, glassBg, glassBorder, chipBg, chipInk;
  final Color insightBg, insightInk, insightMuted, pill, pillInk, ghostBorder;
  final Color navBg, navIcon, navActive, navActiveInk;
  final Gradient bgGradient;

  /// การ์ดลอย / ปุ่ม-ชิปลอยเล็ก / เมนูลอย
  final List<BoxShadow> shadow, shadowSm, navShadow;

  /// Flutter ไม่มี inset shadow ในตัว: ช่องกรอก "จม" ใช้สีพื้นนี้ + เส้นขอบ border แทน
  final Color sunkenFill;

  /// Width of card and control outlines: 1, or 2 in the highest-contrast option.
  final double borderWidth;

  static const light = AppTokens(
    bg: Color(0xFFF3F0E7),
    bgGradient: LinearGradient(
      begin: Alignment.topRight,
      end: Alignment.bottomLeft,
      colors: [Color(0xFFDCE8D5), Color(0xFFF5F2EA), Color(0xFFEFEBE0), Color(0xFFEDE2C8)],
      stops: [0.0, 0.35, 0.75, 1.0],
    ),
    surface: Color(0xFFFFFDF7),
    border: Color(0xFFE3DED0),
    ink: Color(0xFF1F2B23),
    muted: Color(0xFF5B6459),
    primary: Color(0xFF2F5A44),
    onPrimary: Color(0xFFFFFDF7),
    accent: Color(0xFF3F7356),
    onAccent: Color(0xFFFFFDF7),
    green1: Color(0xFFDCE6D6),
    green2: Color(0xFF9DBBA5),
    onGreen2: Color(0xFF1F2B23),
    track: Color(0xFFECE8DC),
    sand: Color(0xFFEFE6D2),
    sandInk: Color(0xFF5A4520),
    sandBar: Color(0xFFD9C79A),
    warnBg: Color(0xFFEEE6D3),
    warnInk: Color(0xFF4E3D1A),
    low: Color(0xFF9A4A2E),
    dot: Color(0xFFB5533C),
    ring: Color(0xFFC9A24A),
    heroBg: Color(0xFF2F5A44),
    heroC1: Color(0xFFE2D3A2),
    heroC2: Color(0xFF6F9E80),
    glassBg: Color(0x29FFFFFF),
    glassBorder: Color(0x52FFFFFF),
    chipBg: Color(0xFFF3EBD2),
    chipInk: Color(0xFF4E3D1A),
    insightBg: Color(0xFF2A4134),
    insightInk: Color(0xFFF6F3EA),
    insightMuted: Color(0xFFBFCBBF),
    pill: Color(0xFFD3E3BE),
    pillInk: Color(0xFF1F2B23),
    ghostBorder: Color(0xFF4A6152),
    navBg: Color(0xFF24382C),
    navIcon: Color(0xFFC4CFC5),
    navActive: Color(0xFFF3F0E7),
    navActiveInk: Color(0xFF24382C),
    shadow: [
      BoxShadow(color: Color(0x0F283426), blurRadius: 2, offset: Offset(0, 1)),
      BoxShadow(color: Color(0x38283426), blurRadius: 26, spreadRadius: -10, offset: Offset(0, 10)),
    ],
    shadowSm: [
      BoxShadow(color: Color(0x14283426), blurRadius: 2, offset: Offset(0, 1)),
      BoxShadow(color: Color(0x29283426), blurRadius: 10, spreadRadius: -4, offset: Offset(0, 4)),
    ],
    navShadow: [BoxShadow(color: Color(0x7318281E), blurRadius: 40, spreadRadius: -16, offset: Offset(0, 20))],
    sunkenFill: Color(0xFFF1EDE3),
  );

  static const dark = AppTokens(
    bg: Color(0xFF0F141C),
    bgGradient: LinearGradient(
      begin: Alignment.topRight,
      end: Alignment.bottomLeft,
      colors: [Color(0xFF1F2E44), Color(0xFF121926), Color(0xFF0C1118), Color(0xFF1B1C2A)],
      stops: [0.0, 0.35, 0.75, 1.0],
    ),
    surface: Color(0xFF1C2430),
    border: Color(0xFF303C4A),
    ink: Color(0xFFE5EAEF),
    muted: Color(0xFFA3AEBB),
    primary: Color(0xFFB3CDBF),
    onPrimary: Color(0xFF111614),
    accent: Color(0xFF8CC7A8),
    onAccent: Color(0xFF111614),
    green1: Color(0xFF2E4A3D),
    green2: Color(0xFF6B9883),
    onGreen2: Color(0xFF0E1512),
    track: Color(0xFF28323E),
    sand: Color(0xFF463A26),
    sandInk: Color(0xFFEBD49B),
    sandBar: Color(0xFFC29A4E),
    warnBg: Color(0xFF51401B),
    warnInk: Color(0xFFF2D88F),
    low: Color(0xFFF0A287),
    dot: Color(0xFFD9725B),
    ring: Color(0xFFB3CDBF),
    heroBg: Color(0xFF1B3330),
    heroC1: Color(0xFF8C7C4A),
    heroC2: Color(0xFF3F6F5C),
    glassBg: Color(0x12FFFFFF),
    glassBorder: Color(0x29FFFFFF),
    chipBg: Color(0xFF3A3322),
    chipInk: Color(0xFFEAD9A8),
    insightBg: Color(0xFF1E3B34),
    insightInk: Color(0xFFEEF2EA),
    insightMuted: Color(0xFFA9C6BC),
    pill: Color(0xFFB3CDBF),
    pillInk: Color(0xFF111614),
    ghostBorder: Color(0xFF3E6358),
    navBg: Color(0xFF222C3A),
    navIcon: Color(0xFFB4BFCB),
    navActive: Color(0xFFB3CDBF),
    navActiveInk: Color(0xFF0F141C),
    shadow: [
      BoxShadow(color: Color(0x66000000), blurRadius: 2, offset: Offset(0, 1)),
      BoxShadow(color: Color(0xA6000000), blurRadius: 28, spreadRadius: -10, offset: Offset(0, 12)),
    ],
    shadowSm: [BoxShadow(color: Color(0x99000000), blurRadius: 10, spreadRadius: -4, offset: Offset(0, 4))],
    navShadow: [BoxShadow(color: Color(0xCC000000), blurRadius: 40, spreadRadius: -16, offset: Offset(0, 20))],
    sunkenFill: Color(0xFF151C26),
  );

  @override
  AppTokens copyWith({
    Color? bg,
    Gradient? bgGradient,
    Color? surface,
    Color? border,
    Color? ink,
    Color? muted,
    Color? primary,
    Color? onPrimary,
    Color? accent,
    Color? onAccent,
    Color? green1,
    Color? green2,
    Color? onGreen2,
    Color? track,
    Color? sand,
    Color? sandInk,
    Color? sandBar,
    Color? warnBg,
    Color? warnInk,
    Color? low,
    Color? dot,
    Color? ring,
    Color? heroBg,
    Color? heroC1,
    Color? heroC2,
    Color? glassBg,
    Color? glassBorder,
    Color? chipBg,
    Color? chipInk,
    Color? insightBg,
    Color? insightInk,
    Color? insightMuted,
    Color? pill,
    Color? pillInk,
    Color? ghostBorder,
    Color? navBg,
    Color? navIcon,
    Color? navActive,
    Color? navActiveInk,
    List<BoxShadow>? shadow,
    List<BoxShadow>? shadowSm,
    List<BoxShadow>? navShadow,
    Color? sunkenFill,
    double? borderWidth,
  }) => AppTokens(
    bg: bg ?? this.bg,
    bgGradient: bgGradient ?? this.bgGradient,
    surface: surface ?? this.surface,
    border: border ?? this.border,
    ink: ink ?? this.ink,
    muted: muted ?? this.muted,
    primary: primary ?? this.primary,
    onPrimary: onPrimary ?? this.onPrimary,
    accent: accent ?? this.accent,
    onAccent: onAccent ?? this.onAccent,
    green1: green1 ?? this.green1,
    green2: green2 ?? this.green2,
    onGreen2: onGreen2 ?? this.onGreen2,
    track: track ?? this.track,
    sand: sand ?? this.sand,
    sandInk: sandInk ?? this.sandInk,
    sandBar: sandBar ?? this.sandBar,
    warnBg: warnBg ?? this.warnBg,
    warnInk: warnInk ?? this.warnInk,
    low: low ?? this.low,
    dot: dot ?? this.dot,
    ring: ring ?? this.ring,
    heroBg: heroBg ?? this.heroBg,
    heroC1: heroC1 ?? this.heroC1,
    heroC2: heroC2 ?? this.heroC2,
    glassBg: glassBg ?? this.glassBg,
    glassBorder: glassBorder ?? this.glassBorder,
    chipBg: chipBg ?? this.chipBg,
    chipInk: chipInk ?? this.chipInk,
    insightBg: insightBg ?? this.insightBg,
    insightInk: insightInk ?? this.insightInk,
    insightMuted: insightMuted ?? this.insightMuted,
    pill: pill ?? this.pill,
    pillInk: pillInk ?? this.pillInk,
    ghostBorder: ghostBorder ?? this.ghostBorder,
    navBg: navBg ?? this.navBg,
    navIcon: navIcon ?? this.navIcon,
    navActive: navActive ?? this.navActive,
    navActiveInk: navActiveInk ?? this.navActiveInk,
    shadow: shadow ?? this.shadow,
    shadowSm: shadowSm ?? this.shadowSm,
    navShadow: navShadow ?? this.navShadow,
    sunkenFill: sunkenFill ?? this.sunkenFill,
    borderWidth: borderWidth ?? this.borderWidth,
  );

  /// Tokens for a light/dark theme at a reading contrast ("ชัด" / "ชัดที่สุด"). Same values as
  /// web/src/styles/display.css, which were checked for ratio: text >= 7:1, outlines >= 3:1.
  static AppTokens forContrast(Brightness brightness, DisplayContrast contrast) {
    final dark = brightness == Brightness.dark;
    final base = dark ? AppTokens.dark : AppTokens.light;
    if (contrast == DisplayContrast.normal) return base;
    final max = contrast == DisplayContrast.max;
    Color c(int v) => Color(0xFF000000 | v);
    final bg = dark ? (max ? c(0x000000) : c(0x0A0F16)) : (max ? c(0xFFFFFF) : c(0xF4F1E8));
    return base.copyWith(
      bg: bg,
      bgGradient: LinearGradient(colors: [bg, bg]),
      surface: dark ? (max ? c(0x0B0F14) : c(0x161E29)) : (max ? c(0xFFFFFF) : c(0xFFFDF7)),
      border: dark ? (max ? c(0xC4CFDA) : c(0x7C8A9B)) : (max ? c(0x1B241E) : c(0x76806F)),
      ink: dark ? c(0xFFFFFF) : (max ? c(0x000000) : c(0x141C16)),
      muted: dark ? (max ? c(0xE3E9EF) : c(0xD0D8E1)) : (max ? c(0x1F2923) : c(0x3B443D)),
      primary: dark ? (max ? c(0xD8EBDF) : c(0xC7DDD0)) : (max ? c(0x0B3B25) : c(0x1F4D38)),
      onPrimary: dark ? (max ? c(0x020A05) : c(0x0A0F16)) : c(0xFFFFFF),
      accent: dark ? (max ? c(0xB4EBCB) : c(0x9BDDB8)) : (max ? c(0x0B5233) : c(0x1F5E3F)),
      onAccent: dark ? (max ? c(0x020A05) : c(0x06120C)) : c(0xFFFFFF),
      green1: dark ? (max ? c(0x285C44) : c(0x2B5A44)) : (max ? c(0xCFE6C6) : c(0xD4E7CC)),
      green2: dark ? (max ? c(0x7FC09C) : c(0x6FAE8C)) : (max ? c(0x7FB88C) : c(0x8FC09B)),
      onGreen2: dark ? (max ? c(0x020A05) : c(0x06120C)) : (max ? c(0x06200F) : c(0x0E2A19)),
      track: dark ? c(0x2A3646) : (max ? c(0xD9D9D0) : c(0xDCD7C6)),
      sand: dark ? (max ? c(0x5C4812) : c(0x5A4818)) : (max ? c(0xF0DDA8) : c(0xEBDDB8)),
      sandInk: dark ? (max ? c(0xFFF0BD) : c(0xFFE9A8)) : (max ? c(0x2E2200) : c(0x3F300A)),
      warnBg: dark ? (max ? c(0x5C4812) : c(0x5A4818)) : (max ? c(0xF6E3A6) : c(0xF2E3B8)),
      warnInk: dark ? (max ? c(0xFFF0BD) : c(0xFFE9A8)) : (max ? c(0x2E2200) : c(0x3E2F08)),
      low: dark ? (max ? c(0xFFC2AC) : c(0xFFB59B)) : (max ? c(0x7A2410) : c(0x8A2F14)),
      ring: dark ? (max ? c(0xD8EBDF) : c(0xC7DDD0)) : (max ? c(0x0B3B25) : c(0x1F4D38)),
      sunkenFill: dark ? (max ? c(0x000000) : c(0x0E141C)) : c(0xFFFFFF),
      borderWidth: max ? 2 : 1,
      // The floating menu uses the card surface (and gets an outline like a card) instead of one dark block
      // that would clash with a white or black page.
      navBg: dark ? (max ? c(0x0B0F14) : c(0x161E29)) : (max ? c(0xFFFFFF) : c(0xFFFDF7)),
      navIcon: dark ? (max ? c(0xE3E9EF) : c(0xD0D8E1)) : (max ? c(0x1F2923) : c(0x3B443D)),
      navActive: dark ? (max ? c(0xD8EBDF) : c(0xC7DDD0)) : (max ? c(0x0B3B25) : c(0x1F4D38)),
      navActiveInk: dark ? (max ? c(0x020A05) : c(0x0A0F16)) : c(0xFFFFFF),
      navShadow: const <BoxShadow>[],
    );
  }

  /// Blends every token so switching light/dark fades instead of snapping.
  @override
  AppTokens lerp(ThemeExtension<AppTokens>? other, double t) {
    if (other is! AppTokens) return this;
    Color c(Color a, Color b) => Color.lerp(a, b, t)!;
    return AppTokens(
      bg: c(bg, other.bg),
      surface: c(surface, other.surface),
      border: c(border, other.border),
      ink: c(ink, other.ink),
      muted: c(muted, other.muted),
      primary: c(primary, other.primary),
      onPrimary: c(onPrimary, other.onPrimary),
      accent: c(accent, other.accent),
      onAccent: c(onAccent, other.onAccent),
      green1: c(green1, other.green1),
      green2: c(green2, other.green2),
      onGreen2: c(onGreen2, other.onGreen2),
      track: c(track, other.track),
      sand: c(sand, other.sand),
      sandInk: c(sandInk, other.sandInk),
      sandBar: c(sandBar, other.sandBar),
      warnBg: c(warnBg, other.warnBg),
      warnInk: c(warnInk, other.warnInk),
      low: c(low, other.low),
      dot: c(dot, other.dot),
      ring: c(ring, other.ring),
      heroBg: c(heroBg, other.heroBg),
      heroC1: c(heroC1, other.heroC1),
      heroC2: c(heroC2, other.heroC2),
      glassBg: c(glassBg, other.glassBg),
      glassBorder: c(glassBorder, other.glassBorder),
      chipBg: c(chipBg, other.chipBg),
      chipInk: c(chipInk, other.chipInk),
      insightBg: c(insightBg, other.insightBg),
      insightInk: c(insightInk, other.insightInk),
      insightMuted: c(insightMuted, other.insightMuted),
      pill: c(pill, other.pill),
      pillInk: c(pillInk, other.pillInk),
      ghostBorder: c(ghostBorder, other.ghostBorder),
      navBg: c(navBg, other.navBg),
      navIcon: c(navIcon, other.navIcon),
      navActive: c(navActive, other.navActive),
      navActiveInk: c(navActiveInk, other.navActiveInk),
      sunkenFill: c(sunkenFill, other.sunkenFill),
      borderWidth: borderWidth + (other.borderWidth - borderWidth) * t,
      bgGradient: Gradient.lerp(bgGradient, other.bgGradient, t)!,
      shadow: BoxShadow.lerpList(shadow, other.shadow, t)!,
      shadowSm: BoxShadow.lerpList(shadowSm, other.shadowSm, t)!,
      navShadow: BoxShadow.lerpList(navShadow, other.navShadow, t)!,
    );
  }
}

extension AppTokensX on BuildContext {
  AppTokens get tokens => Theme.of(this).extension<AppTokens>()!;
}

class AppTheme {
  static ThemeData get light => _build(AppTokens.light, Brightness.light);
  static ThemeData get dark => _build(AppTokens.dark, Brightness.dark);

  /// The theme at a reading contrast (see display_options.dart); [DisplayContrast.normal] is [light] / [dark].
  static ThemeData withContrast(Brightness brightness, DisplayContrast contrast) =>
      _build(AppTokens.forContrast(brightness, contrast), brightness);

  static ThemeData _build(AppTokens t, Brightness b) {
    final scheme = ColorScheme(
      brightness: b,
      primary: t.primary,
      onPrimary: t.onPrimary,
      secondary: t.accent,
      onSecondary: t.onAccent,
      tertiary: t.sandBar,
      onTertiary: t.sandInk,
      error: t.low,
      onError: t.surface,
      surface: t.surface,
      onSurface: t.ink,
      onSurfaceVariant: t.muted,
      outline: t.border,
      outlineVariant: t.border,
    );

    final text = TextTheme(
      displayLarge: TextStyle(
        fontFamily: AppFonts.display,
        fontSize: 58,
        fontWeight: FontWeight.w700,
        letterSpacing: -2,
        height: 1,
        color: t.ink,
      ),
      displayMedium: TextStyle(
        fontFamily: AppFonts.display,
        fontSize: 52,
        fontWeight: FontWeight.w700,
        letterSpacing: -1.5,
        height: 1,
        color: t.ink,
      ),
      headlineSmall: TextStyle(
        fontFamily: AppFonts.display,
        fontSize: 24,
        fontWeight: FontWeight.w700,
        letterSpacing: -0.3,
        color: t.ink,
      ),
      titleLarge: TextStyle(fontFamily: AppFonts.display, fontSize: 20, fontWeight: FontWeight.w700, color: t.ink),
      titleMedium: TextStyle(fontFamily: AppFonts.body, fontSize: 15, fontWeight: FontWeight.w600, color: t.ink),
      bodyLarge: TextStyle(fontFamily: AppFonts.body, fontSize: 15, color: t.ink),
      bodyMedium: TextStyle(fontFamily: AppFonts.body, fontSize: 14, color: t.ink),
      bodySmall: TextStyle(fontFamily: AppFonts.body, fontSize: 13, color: t.muted),
      labelMedium: TextStyle(fontFamily: AppFonts.body, fontSize: 12, fontWeight: FontWeight.w600, color: t.muted),
    );

    return ThemeData(
      useMaterial3: true,
      brightness: b,
      colorScheme: scheme,
      scaffoldBackgroundColor: Colors.transparent, // ใช้ AppBackground ห่อ Scaffold เพื่อได้พื้นไล่เฉด
      fontFamily: AppFonts.body,
      textTheme: text,
      extensions: [t],
      appBarTheme: AppBarTheme(
        backgroundColor: Colors.transparent,
        foregroundColor: t.ink,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        systemOverlayStyle: (b == Brightness.dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark).copyWith(
          statusBarColor: Colors.transparent,
        ),
        titleTextStyle: TextStyle(
          fontFamily: AppFonts.display,
          fontSize: 22,
          fontWeight: FontWeight.w700,
          color: t.ink,
        ),
      ),
      floatingActionButtonTheme: FloatingActionButtonThemeData(
        backgroundColor: t.primary,
        foregroundColor: t.onPrimary,
        elevation: 2,
        shape: const StadiumBorder(),
      ),
      bottomSheetTheme: BottomSheetThemeData(
        backgroundColor: t.surface,
        modalBackgroundColor: t.surface,
        shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: t.insightBg,
        contentTextStyle: TextStyle(fontFamily: AppFonts.body, fontSize: 14, color: t.insightInk),
        behavior: SnackBarBehavior.floating,
        shape: const RoundedRectangleBorder(borderRadius: AppRadius.input),
      ),
      cardTheme: CardThemeData(
        color: t.surface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: AppRadius.card,
          side: BorderSide(color: t.border, width: t.borderWidth),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: t.primary,
          foregroundColor: t.onPrimary,
          minimumSize: const Size(44, 48),
          shape: const StadiumBorder(),
          textStyle: const TextStyle(fontFamily: AppFonts.body, fontSize: 15, fontWeight: FontWeight.w600),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: t.ink,
          backgroundColor: t.surface,
          minimumSize: const Size(44, 48),
          side: BorderSide(color: t.border, width: t.borderWidth),
          shape: const StadiumBorder(),
        ),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: t.surface,
        selectedColor: t.primary,
        labelStyle: TextStyle(fontFamily: AppFonts.body, fontSize: 14, color: t.ink),
        secondaryLabelStyle: TextStyle(
          fontFamily: AppFonts.body,
          fontSize: 14,
          fontWeight: FontWeight.w600,
          color: t.onPrimary,
        ),
        side: BorderSide(color: t.border, width: t.borderWidth),
        shape: const StadiumBorder(),
        showCheckmark: false,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: t.sunkenFill,
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
        labelStyle: TextStyle(color: t.muted),
        hintStyle: TextStyle(color: t.muted),
        border: OutlineInputBorder(
          borderRadius: AppRadius.input,
          borderSide: BorderSide(color: t.border, width: t.borderWidth),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: AppRadius.input,
          borderSide: BorderSide(color: t.border, width: t.borderWidth),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: AppRadius.input,
          borderSide: BorderSide(color: t.accent, width: 2),
        ),
      ),
      dividerTheme: DividerThemeData(color: t.border, thickness: 1, space: 1),
    );
  }
}

/// พื้นหลังไล่เฉดของทุกหน้า: ห่อไว้นอก Scaffold
class AppBackground extends StatelessWidget {
  const AppBackground({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) {
    // Status-bar icons follow the theme, also on screens without an AppBar.
    final dark = Theme.of(context).brightness == Brightness.dark;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: (dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark).copyWith(
        statusBarColor: Colors.transparent,
      ),
      child: DecoratedBox(
        decoration: BoxDecoration(gradient: context.tokens.bgGradient),
        child: child,
      ),
    );
  }
}
