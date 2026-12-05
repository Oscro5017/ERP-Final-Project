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
  });

  final Color bg, surface, border, ink, muted, primary, onPrimary, accent, onAccent;
  final Color green1, green2, track, sand, sandInk, sandBar, warnBg, warnInk, low, dot, ring;
  final Color heroBg, heroC1, heroC2, glassBg, glassBorder, chipBg, chipInk;
  final Color insightBg, insightInk, insightMuted, pill, pillInk, ghostBorder;
  final Color navBg, navIcon, navActive, navActiveInk;
  final Gradient bgGradient;

  /// การ์ดลอย / ปุ่ม-ชิปลอยเล็ก / เมนูลอย
  final List<BoxShadow> shadow, shadowSm, navShadow;

  /// Flutter ไม่มี inset shadow ในตัว: ช่องกรอก "จม" ใช้สีพื้นนี้ + เส้นขอบ border แทน
  final Color sunkenFill;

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
    bg: Color(0xFF111712),
    bgGradient: LinearGradient(
      begin: Alignment.topRight,
      end: Alignment.bottomLeft,
      colors: [Color(0xFF1E3125), Color(0xFF131A15), Color(0xFF0F1410), Color(0xFF24211A)],
      stops: [0.0, 0.35, 0.75, 1.0],
    ),
    surface: Color(0xFF1A221C),
    border: Color(0xFF29332B),
    ink: Color(0xFFE6EBE3),
    muted: Color(0xFFA2ADA3),
    primary: Color(0xFFCFE3B4),
    onPrimary: Color(0xFF111712),
    accent: Color(0xFF86BB98),
    onAccent: Color(0xFF111712),
    green1: Color(0xFF2C3B30),
    green2: Color(0xFF4F7A5E),
    track: Color(0xFF252C26),
    sand: Color(0xFF2E2A1F),
    sandInk: Color(0xFFE3CF9E),
    sandBar: Color(0xFF8C7C4A),
    warnBg: Color(0xFF2B271C),
    warnInk: Color(0xFFE3CF9E),
    low: Color(0xFFE89A7E),
    dot: Color(0xFFD9725B),
    ring: Color(0xFFE6C46A),
    heroBg: Color(0xFF1C3326),
    heroC1: Color(0xFF8C7C4A),
    heroC2: Color(0xFF3E7454),
    glassBg: Color(0x12FFFFFF),
    glassBorder: Color(0x29FFFFFF),
    chipBg: Color(0xFF3A3322),
    chipInk: Color(0xFFEAD9A8),
    insightBg: Color(0xFF213529),
    insightInk: Color(0xFFEEF2EA),
    insightMuted: Color(0xFFA9B8AC),
    pill: Color(0xFFCFE3B4),
    pillInk: Color(0xFF111712),
    ghostBorder: Color(0xFF3E5545),
    navBg: Color(0xFF0B100C),
    navIcon: Color(0xFFA9B5AB),
    navActive: Color(0xFFCFE3B4),
    navActiveInk: Color(0xFF111712),
    shadow: [
      BoxShadow(color: Color(0x66000000), blurRadius: 2, offset: Offset(0, 1)),
      BoxShadow(color: Color(0xA6000000), blurRadius: 28, spreadRadius: -10, offset: Offset(0, 12)),
    ],
    shadowSm: [BoxShadow(color: Color(0x99000000), blurRadius: 10, spreadRadius: -4, offset: Offset(0, 4))],
    navShadow: [BoxShadow(color: Color(0xCC000000), blurRadius: 40, spreadRadius: -16, offset: Offset(0, 20))],
    sunkenFill: Color(0xFF151B16),
  );

  @override
  AppTokens copyWith() => this;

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
        titleTextStyle: TextStyle(fontFamily: AppFonts.display, fontSize: 22, fontWeight: FontWeight.w700, color: t.ink),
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
          side: BorderSide(color: t.border),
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
          side: BorderSide(color: t.border),
          shape: const StadiumBorder(),
        ),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: t.surface,
        selectedColor: t.primary,
        labelStyle: TextStyle(fontFamily: AppFonts.body, fontSize: 14, color: t.ink),
        secondaryLabelStyle: TextStyle(fontFamily: AppFonts.body, fontSize: 14, fontWeight: FontWeight.w600, color: t.onPrimary),
        side: BorderSide(color: t.border),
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
          borderSide: BorderSide(color: t.border),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: AppRadius.input,
          borderSide: BorderSide(color: t.border),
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
      value: (dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark).copyWith(statusBarColor: Colors.transparent),
      child: DecoratedBox(
        decoration: BoxDecoration(gradient: context.tokens.bgGradient),
        child: child,
      ),
    );
  }
}
