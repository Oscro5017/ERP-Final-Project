import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api_service.dart';

/// Shows short messages from anywhere, such as a reminder that arrives while the app is open.
final GlobalKey<ScaffoldMessengerState> messengerKey = GlobalKey<ScaffoldMessengerState>();

// The farm server sends with the FCM HTTP v1 `token` field, which takes a registration
// token. getToken/onTokenRefresh/deleteToken still give that token; the newer
// register()/onRegistered give an installation ID for a different send method.
// ignore_for_file: deprecated_member_use

/// Push notifications through Firebase Cloud Messaging.
///
/// The farm server sends one short summary each morning ("มีการแจ้งเตือน 3 รายการ");
/// the details stay on the server. The phone registers its token after login and
/// removes it on logout. Without Firebase the app still works, just without pushes.
class PushService {
  static const _tokenKey = 'push_token';
  static bool _ready = false;

  static Future<void> init() async {
    try {
      await Firebase.initializeApp();
      _ready = true;
      FirebaseMessaging.onMessage.listen((message) {
        final notification = message.notification;
        if (notification == null) return;
        messengerKey.currentState?.showSnackBar(
          SnackBar(content: Text([notification.title, notification.body].whereType<String>().join('\n'))),
        );
      });
      FirebaseMessaging.instance.onTokenRefresh.listen((token) => _send(token));
    } catch (error) {
      debugPrint('Push notifications are off: $error');
    }
  }

  /// Ask permission (Android 13+) and give the server this phone's token.
  static Future<void> registerAfterLogin() async {
    if (!_ready || !await ApiService.hasServerSession()) return;
    try {
      final settings = await FirebaseMessaging.instance.requestPermission();
      if (settings.authorizationStatus == AuthorizationStatus.denied) return;
      final token = await FirebaseMessaging.instance.getToken();
      if (token != null) await _send(token);
    } catch (error) {
      debugPrint('Could not register for push notifications: $error');
    }
  }

  /// Stop pushes to this phone; call before the login token is cleared.
  static Future<void> unregisterBeforeLogout() async {
    if (!_ready) return;
    final prefs = await SharedPreferences.getInstance();
    final token = prefs.getString(_tokenKey);
    try {
      if (token != null) await ApiService.removePushDevice(token);
      await FirebaseMessaging.instance.deleteToken();
    } catch (error) {
      debugPrint('Could not unregister push notifications: $error');
    }
    await prefs.remove(_tokenKey);
  }

  static Future<void> _send(String token) async {
    if (!await ApiService.hasServerSession()) return;
    try {
      await ApiService.registerPushDevice(token);
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_tokenKey, token);
    } catch (error) {
      debugPrint('Could not send the push token: $error');
    }
  }
}
