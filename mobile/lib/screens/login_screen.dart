import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../providers/auth_provider.dart';
import '../services/api_service.dart';
import '../theme/app_theme.dart';
import '../widgets/app_ui.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _usernameController = TextEditingController(text: 'owner');
  final _passwordController = TextEditingController(text: 'owner123');
  final _urlController = TextEditingController(text: ApiService.baseUrl);
  bool _obscurePassword = true;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _urlController.text = ApiService.baseUrl;
  }

  void _handleLogin() async {
    setState(() => _errorMessage = null);
    final username = _usernameController.text.trim();
    final password = _passwordController.text.trim();
    final url = _urlController.text.trim();

    if (url.isNotEmpty) {
      await ApiService.setBaseUrl(url);
    }

    if (username.isEmpty || password.isEmpty) {
      setState(() => _errorMessage = 'กรอกชื่อผู้ใช้และรหัสผ่าน');
      return;
    }

    if (!mounted) return;
    final authProvider = Provider.of<AuthProvider>(context, listen: false);
    final success = await authProvider.login(username, password);
    if (!success && mounted) {
      setState(() => _errorMessage = authProvider.lastError ?? 'เข้าสู่ระบบไม่สำเร็จ');
    }
  }

  @override
  Widget build(BuildContext context) {
    final authProvider = Provider.of<AuthProvider>(context);
    final t = context.tokens;
    final text = Theme.of(context).textTheme;

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Center(
                    child: Container(
                      width: 76,
                      height: 76,
                      decoration: BoxDecoration(color: t.primary, borderRadius: AppRadius.card, boxShadow: t.shadow),
                      child: Icon(Icons.eco_outlined, size: 40, color: t.onPrimary),
                    ),
                  ),
                  const SizedBox(height: 18),
                  Text('บ้านผักสดฟาร์ม', textAlign: TextAlign.center, style: text.headlineSmall?.copyWith(fontSize: 28)),
                  const SizedBox(height: 4),
                  Text('ระบบจัดการฟาร์ม', textAlign: TextAlign.center, style: text.bodySmall?.copyWith(fontSize: 14)),
                  const SizedBox(height: 28),
                  AppCard(
                    padding: const EdgeInsets.all(18),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (_errorMessage != null) ...[
                          Container(
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(color: t.warnBg, borderRadius: AppRadius.tile),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Icon(Icons.error_outline, size: 20, color: t.low),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    _errorMessage!,
                                    style: TextStyle(color: t.warnInk, fontWeight: FontWeight.w500),
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 14),
                        ],
                        TextField(
                          controller: _usernameController,
                          textInputAction: TextInputAction.next,
                          decoration: const InputDecoration(labelText: 'ชื่อผู้ใช้', prefixIcon: Icon(Icons.person_outline)),
                        ),
                        const SizedBox(height: 12),
                        TextField(
                          controller: _passwordController,
                          obscureText: _obscurePassword,
                          onSubmitted: (_) => _handleLogin(),
                          decoration: InputDecoration(
                            labelText: 'รหัสผ่าน',
                            prefixIcon: const Icon(Icons.lock_outline),
                            suffixIcon: IconButton(
                              tooltip: _obscurePassword ? 'แสดงรหัสผ่าน' : 'ซ่อนรหัสผ่าน',
                              icon: Icon(_obscurePassword ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                              onPressed: () => setState(() => _obscurePassword = !_obscurePassword),
                            ),
                          ),
                        ),
                        const SizedBox(height: 18),
                        FilledButton(
                          onPressed: authProvider.isSigningIn ? null : _handleLogin,
                          style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                          child: authProvider.isSigningIn
                              ? SizedBox.square(
                                  dimension: 20,
                                  child: CircularProgressIndicator(strokeWidth: 2, color: t.onPrimary),
                                )
                              : const Text('เข้าสู่ระบบ', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  Theme(
                    data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
                    child: ExpansionTile(
                      tilePadding: const EdgeInsets.symmetric(horizontal: 8),
                      iconColor: t.muted,
                      collapsedIconColor: t.muted,
                      title: Text('ที่อยู่เซิร์ฟเวอร์', style: text.bodyMedium),
                      subtitle: Text(ApiService.baseUrl, style: text.bodySmall),
                      children: [
                        Padding(
                          padding: const EdgeInsets.fromLTRB(4, 4, 4, 8),
                          child: TextField(
                            controller: _urlController,
                            keyboardType: TextInputType.url,
                            decoration: const InputDecoration(labelText: 'ที่อยู่เซิร์ฟเวอร์'),
                          ),
                        ),
                      ],
                    ),
                  ),
                  // Demo shortcuts for the seeded accounts.
                  Wrap(
                    alignment: WrapAlignment.center,
                    crossAxisAlignment: WrapCrossAlignment.center,

                    children: [
                      TextButton(
                        onPressed: () {
                          _usernameController.text = 'owner';
                          _passwordController.text = 'owner123';
                          _handleLogin();
                        },
                        child: const Text('เข้าแบบเจ้าของ'),
                      ),
                      Text('·', style: TextStyle(color: t.muted)),
                      TextButton(
                        onPressed: () {
                          _usernameController.text = 'developer';
                          _passwordController.text = 'developer123';
                          _handleLogin();
                        },
                        child: const Text('เข้าแบบนักพัฒนา'),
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
