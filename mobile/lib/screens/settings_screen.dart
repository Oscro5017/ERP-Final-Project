import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../providers/auth_provider.dart';
import '../providers/theme_provider.dart';
import '../services/api_service.dart';
import '../theme/app_theme.dart';
import '../widgets/app_ui.dart';
import '../widgets/display_settings.dart';

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  final _urlController = TextEditingController(text: ApiService.baseUrl);

  @override
  void dispose() {
    _urlController.dispose();
    super.dispose();
  }

  Future<void> _saveUrl() async {
    final url = _urlController.text.trim();
    if (url.isEmpty) return;
    FocusScope.of(context).unfocus();
    await ApiService.setBaseUrl(url);
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('บันทึกที่อยู่เซิร์ฟเวอร์แล้ว')));
  }

  Future<void> _logout(AuthProvider auth) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('ออกจากระบบ?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('ยกเลิก')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('ออกจากระบบ')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    // This page is pushed over the shell; close it so the login screen is what shows.
    Navigator.of(context).popUntil((route) => route.isFirst);
    await auth.logout();
  }

  @override
  Widget build(BuildContext context) {
    final auth = Provider.of<AuthProvider>(context);
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final name = auth.user?.username ?? '-';

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
      children: [
        AppCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  CircleAvatar(
                    radius: 24,
                    backgroundColor: t.primary,
                    child: Text(
                      name.isEmpty ? '-' : name.characters.first.toUpperCase(),
                      style: TextStyle(
                        fontFamily: AppFonts.display,
                        fontWeight: FontWeight.w700,
                        fontSize: 18,
                        color: t.onPrimary,
                      ),
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(name, style: text.titleLarge),
                        Text(auth.isOwner ? 'เจ้าของฟาร์ม' : 'นักพัฒนา', style: text.bodySmall),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(color: auth.isOwner ? t.green1 : t.warnBg, borderRadius: AppRadius.tile),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Icon(
                      auth.isOwner ? Icons.verified_user_outlined : Icons.lock_outline,
                      size: 18,
                      color: auth.isOwner ? t.primary : t.warnInk,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        auth.isOwner
                            ? 'เห็นข้อมูลทั้งหมด รวมถึงลูกค้า รายได้ และสูตรปุ๋ย/ยา'
                            : 'ข้อมูลลูกค้า จำนวนเงิน ชื่อปุ๋ย/ยา และบันทึกที่เจ้าของพิมพ์เองจะถูกปิดไว้',
                        style: TextStyle(fontSize: 13, color: auth.isOwner ? t.primary : t.warnInk),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 18),
        Text('หน้าตา', style: text.titleLarge?.copyWith(fontSize: 18)),
        const SizedBox(height: 10),
        AppCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text('ธีม', style: text.titleMedium),
              const SizedBox(height: 10),
              Consumer<ThemeProvider>(
                builder: (context, theme, _) => SegmentedButton<ThemeMode>(
                  showSelectedIcon: false,
                  style: SegmentedButton.styleFrom(
                    minimumSize: const Size(0, 48),
                    backgroundColor: t.surface,
                    foregroundColor: t.ink,
                    selectedBackgroundColor: t.primary,
                    selectedForegroundColor: t.onPrimary,
                    side: BorderSide(color: t.border),
                  ),
                  segments: const [
                    ButtonSegment(value: ThemeMode.system, label: Text('ตามเครื่อง')),
                    ButtonSegment(value: ThemeMode.light, label: Text('สว่าง')),
                    ButtonSegment(value: ThemeMode.dark, label: Text('มืด')),
                  ],
                  selected: {theme.mode},
                  onSelectionChanged: (s) => theme.setMode(s.first),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 18),
        Text('ตัวอักษรและความชัด', style: text.titleLarge?.copyWith(fontSize: 18)),
        const SizedBox(height: 10),
        const DisplaySettingsCard(),
        const SizedBox(height: 18),
        Text('การเชื่อมต่อ', style: text.titleLarge?.copyWith(fontSize: 18)),
        const SizedBox(height: 10),
        AppCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              TextField(
                controller: _urlController,
                keyboardType: TextInputType.url,
                decoration: const InputDecoration(labelText: 'ที่อยู่เซิร์ฟเวอร์', hintText: 'http://10.0.2.2:8000'),
                onSubmitted: (_) => _saveUrl(),
              ),
              const SizedBox(height: 6),
              Text('เปลี่ยนเมื่อย้ายเซิร์ฟเวอร์ เช่น จากคอมไปที่ Raspberry Pi', style: text.bodySmall),
              const SizedBox(height: 12),
              FilledButton(onPressed: _saveUrl, child: const Text('บันทึก')),
            ],
          ),
        ),
        const SizedBox(height: 24),
        OutlinedButton.icon(
          onPressed: () => _logout(auth),
          icon: Icon(Icons.logout, color: t.low),
          label: Text(
            'ออกจากระบบ',
            style: TextStyle(color: t.low, fontWeight: FontWeight.w600),
          ),
          style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52)),
        ),
      ],
    );
  }
}
