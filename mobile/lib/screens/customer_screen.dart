import 'package:flutter/material.dart';

import '../models/customer.dart';
import '../services/api_service.dart';
import '../theme/app_theme.dart';
import '../theme/motion.dart';
import '../widgets/app_ui.dart';

/// Customers ranked by income over the last 12 months (owner wants per-customer comparison).
class CustomerScreen extends StatefulWidget {
  const CustomerScreen({super.key});

  @override
  State<CustomerScreen> createState() => _CustomerScreenState();
}

class _CustomerScreenState extends State<CustomerScreen> {
  bool _isLoading = true;
  String? _error;
  List<Customer> _customers = [];
  RevenueSummary? _revenue;
  String? _revenueError;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      _customers = await ApiService.getCustomers();
    } catch (e) {
      _error = e.toString().replaceFirst('Exception: ', '');
    }
    try {
      final now = DateTime.now();
      _revenue = await ApiService.getCustomerRevenue(now.subtract(const Duration(days: 365)), now);
      _revenueError = null;
    } catch (e) {
      _revenue = null;
      _revenueError = 'โหลดรายได้ไม่สำเร็จ';
    }
    if (mounted) setState(() => _isLoading = false);
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final masked = _customers.any((c) => c.isMasked) || (_revenue?.isMasked ?? false);

    // Rank by income; customers with no income in the period go last.
    final incomeById = {for (final r in _revenue?.byCustomer ?? const <CustomerIncome>[]) r.customerId: r};
    final ranked = [..._customers]
      ..sort((a, b) {
        final ra = incomeById[a.id]?.rank ?? 1 << 20;
        final rb = incomeById[b.id]?.rank ?? 1 << 20;
        return ra.compareTo(rb);
      });
    final maxIncome = _revenue?.byCustomer.map((r) => r.income ?? 0).fold<double>(0, (a, b) => b > a ? b : a) ?? 0;

    return RefreshIndicator(
      onRefresh: _load,
      color: t.primary,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
        children: [
          if (masked) ...[
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(color: t.warnBg, borderRadius: AppRadius.card),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(Icons.lock_outline, color: t.warnInk, size: 20),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      'กำลังดูในสิทธิ์นักพัฒนา ชื่อ ข้อมูลติดต่อ พื้นที่ และรายได้ของลูกค้าถูกปิดไว้',
                      style: TextStyle(fontSize: 13, color: t.warnInk, fontWeight: FontWeight.w500),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
          ],
          if (_isLoading)
            const Padding(
              padding: EdgeInsets.all(48),
              child: Center(child: CircularProgressIndicator()),
            )
          else if (_error != null)
            ErrorCard(message: _error!, onRetry: _load)
          else ...[
            AppCard(
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('รายได้ 12 เดือนล่าสุด', style: text.bodySmall),
                        const SizedBox(height: 2),
                        _revenueError != null
                            ? Text(_revenueError!, style: TextStyle(color: t.low))
                            : (_revenue?.isMasked ?? masked)
                            ? MaskedAmount(style: _bigNumber(t))
                            : Text('฿${formatBaht(_revenue?.total ?? 0)}', style: _bigNumber(t)),
                      ],
                    ),
                  ),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      Text('${_customers.length}', style: _bigNumber(t).copyWith(color: t.ink)),
                      Text('ลูกค้า', style: text.bodySmall),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 18),
            Text('เทียบรายได้ต่อลูกค้า', style: text.titleLarge?.copyWith(fontSize: 18)),
            const SizedBox(height: 10),
            if (ranked.isEmpty)
              Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  color: t.surface,
                  borderRadius: AppRadius.card,
                  border: Border.all(color: t.border),
                ),
                child: Text(
                  'ยังไม่มีลูกค้าในระบบ',
                  style: text.bodyMedium?.copyWith(color: t.muted),
                  textAlign: TextAlign.center,
                ),
              )
            else
              AppCard(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Column(
                  children: [
                    for (final (i, customer) in ranked.indexed) ...[
                      if (i > 0) const Divider(indent: 66),
                      _CustomerRow(customer: customer, income: incomeById[customer.id], maxIncome: maxIncome),
                    ],
                  ],
                ),
              ),
          ],
        ],
      ),
    );
  }

  TextStyle _bigNumber(AppTokens t) =>
      TextStyle(fontFamily: AppFonts.display, fontSize: 30, fontWeight: FontWeight.w700, letterSpacing: -0.5, color: t.accent);
}

class _CustomerRow extends StatelessWidget {
  const _CustomerRow({required this.customer, required this.income, required this.maxIncome});

  final Customer customer;
  final CustomerIncome? income;
  final double maxIncome;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final masked = customer.isMasked || customer.decryptFailed;
    final value = income?.income;
    final amountMasked = income != null && value == null;
    final initial = masked || customer.name.isEmpty ? '' : customer.name.characters.first;

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 38,
            height: 38,
            alignment: Alignment.center,
            decoration: BoxDecoration(color: masked ? t.track : t.green1, borderRadius: AppRadius.tile),
            child: masked
                ? Icon(Icons.lock_outline, size: 18, color: t.muted)
                : Text(
                    initial,
                    style: TextStyle(fontFamily: AppFonts.display, fontWeight: FontWeight.w700, color: t.accent),
                  ),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: masked
                          ? Align(alignment: Alignment.centerLeft, child: MaskedText(customer.name))
                          : Text(customer.name, style: text.titleMedium),
                    ),
                    const SizedBox(width: 8),
                    amountMasked
                        ? MaskedAmount(
                            style: TextStyle(
                              fontFamily: AppFonts.display,
                              fontSize: 16,
                              fontWeight: FontWeight.w700,
                              color: t.ink,
                            ),
                          )
                        : Text(
                            value == null ? '฿0' : '฿${formatBaht(value)}',
                            style: TextStyle(
                              fontFamily: AppFonts.display,
                              fontSize: 16,
                              fontWeight: FontWeight.w700,
                              color: value == null ? t.muted : t.ink,
                            ),
                          ),
                  ],
                ),
                const SizedBox(height: 4),
                if (!masked && (customer.contact.isNotEmpty || (customer.area ?? '').isNotEmpty))
                  Text([customer.contact, customer.area ?? ''].where((s) => s.isNotEmpty).join(' · '), style: text.bodySmall),
                if (masked) Text('ข้อมูลติดต่อถูกปิด', style: text.bodySmall),
                if (value != null && maxIncome > 0) ...[
                  const SizedBox(height: 8),
                  Semantics(
                    label: 'สัดส่วนรายได้ ${income?.sharePct?.toStringAsFixed(0) ?? '-'} เปอร์เซ็นต์',
                    excludeSemantics: true,
                    child: Row(
                      children: [
                        Expanded(
                          child: ClipRRect(
                            borderRadius: BorderRadius.circular(4),
                            child: TweenAnimationBuilder<double>(
                              tween: Tween(begin: 0, end: value / maxIncome),
                              duration: Motion.of(context, Motion.slow),
                              curve: Motion.ease,
                              builder: (context, v, _) =>
                                  LinearProgressIndicator(value: v, minHeight: 8, backgroundColor: t.track, color: t.accent),
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        SizedBox(
                          width: 40,
                          child: Text(
                            '${income?.sharePct?.toStringAsFixed(0) ?? '-'}%',
                            textAlign: TextAlign.end,
                            style: TextStyle(fontSize: 12, color: t.muted),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}
