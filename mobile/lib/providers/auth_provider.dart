import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/app_user.dart';
import '../services/api_service.dart';
import '../services/push_service.dart';

class AuthProvider with ChangeNotifier {
  AppUser? _user;
  bool _isLoading = false; // checking a saved session at start-up
  bool _isSigningIn = false; // keeps the login screen (and its error) on screen while signing in
  String? _lastError;

  AppUser? get user => _user;
  bool get isAuthenticated => _user != null;
  bool get isLoading => _isLoading;
  bool get isSigningIn => _isSigningIn;
  String? get lastError => _lastError;
  bool get isOwner => _user?.isOwner ?? false;
  bool get isDeveloper => _user?.isDeveloper ?? true;

  Future<void> checkAuth() async {
    _isLoading = true;
    notifyListeners();

    final prefs = await SharedPreferences.getInstance();
    final token = prefs.getString('jwt_token');
    final username = prefs.getString('username');
    final role = prefs.getString('role');

    // Sessions from the old offline test login never worked against the server.
    if (token != null && token.startsWith('mock_jwt_token_')) {
      await prefs.remove('jwt_token');
      await prefs.remove('username');
      await prefs.remove('role');
    } else if (token != null && username != null && role != null) {
      _user = AppUser(username: username, role: role, token: token);
    }
    _isLoading = false;
    notifyListeners();
    if (_user != null) PushService.registerAfterLogin();
  }

  Future<bool> login(String username, String password) async {
    _isSigningIn = true;
    notifyListeners();

    try {
      final loggedInUser = await ApiService.login(username, password);
      _user = loggedInUser;
      _isSigningIn = false;
      notifyListeners();
      PushService.registerAfterLogin();
      return true;
    } catch (e) {
      _lastError = e.toString().replaceFirst('Exception: ', '');
      _isSigningIn = false;
      notifyListeners();
      return false;
    }
  }

  Future<void> logout() async {
    await PushService.unregisterBeforeLogout();
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('jwt_token');
    await prefs.remove('username');
    await prefs.remove('role');
    _user = null;
    notifyListeners();
  }
}
