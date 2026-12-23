import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'providers/auth_provider.dart';
import 'providers/display_provider.dart';
import 'providers/theme_provider.dart';
import 'screens/login_screen.dart';
import 'screens/main_shell.dart';
import 'services/api_service.dart';
import 'services/push_service.dart';
import 'theme/app_theme.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await ApiService.init();
  // Firebase must never hold up the first frame: if it stalls, the app would sit on a black screen.
  unawaited(PushService.init());
  final themeProvider = ThemeProvider();
  await themeProvider.load(); // before the first frame, so a dark choice doesn't flash light
  final displayProvider = DisplayProvider();
  await displayProvider.load();
  runApp(ErpOrganicFarmApp(themeProvider: themeProvider, displayProvider: displayProvider));
}

class ErpOrganicFarmApp extends StatelessWidget {
  const ErpOrganicFarmApp({super.key, required this.themeProvider, required this.displayProvider});

  final ThemeProvider themeProvider;
  final DisplayProvider displayProvider;

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        ChangeNotifierProvider(create: (_) => AuthProvider()..checkAuth()),
        ChangeNotifierProvider.value(value: themeProvider),
        ChangeNotifierProvider.value(value: displayProvider),
      ],
      child: Consumer2<ThemeProvider, DisplayProvider>(
        builder: (context, theme, display, _) => MaterialApp(
          title: 'ERP Organic Farm',
          scaffoldMessengerKey: messengerKey,
          debugShowCheckedModeBanner: false,
          theme: AppTheme.withContrast(Brightness.light, display.options.contrast),
          darkTheme: AppTheme.withContrast(Brightness.dark, display.options.contrast),
          themeMode: theme.mode,
          themeAnimationDuration: const Duration(milliseconds: 350),
          themeAnimationCurve: Curves.easeInOut,
          // Scaffolds are transparent; this paints the gradient behind every route.
          // Text size: the chosen step multiplies the phone's own setting (kept under 2x so nothing breaks).
          builder: (context, child) {
            final media = MediaQuery.of(context);
            final scale = (media.textScaler.scale(1) * display.options.size.scale).clamp(1.0, 2.0);
            return MediaQuery(
              data: media.copyWith(textScaler: TextScaler.linear(scale)),
              child: AppBackground(child: child ?? const SizedBox.shrink()),
            );
          },
          home: const AuthWrapper(),
        ),
      ),
    );
  }
}

class AuthWrapper extends StatelessWidget {
  const AuthWrapper({super.key});

  @override
  Widget build(BuildContext context) {
    final authProvider = Provider.of<AuthProvider>(context);

    if (authProvider.isLoading) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }

    if (!authProvider.isAuthenticated) {
      return const LoginScreen();
    }

    return const MainShell();
  }
}
