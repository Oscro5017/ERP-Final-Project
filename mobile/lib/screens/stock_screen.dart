import 'package:flutter/material.dart';

import '../models/product.dart';
import '../services/api_service.dart';
import '../theme/app_theme.dart';
import '../widgets/app_ui.dart';
import 'product_sheets.dart';

/// "คลัง" tab: stock balances, search, filter, count adjustment, add and edit
/// (docs/ui-mockups/Stock.dc.html). Receiving and shipping documents are not here yet.
class StockScreen extends StatefulWidget {
  const StockScreen({super.key, this.loadProducts = ApiService.getProducts});

  final Future<List<Product>> Function() loadProducts;

  @override
  State<StockScreen> createState() => _StockScreenState();
}

class _StockScreenState extends State<StockScreen> {
  bool _isLoading = true;
  String? _error;
  List<Product> _products = [];
  String _query = '';
  ProductGroup? _group;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final products = await widget.loadProducts();
      if (!mounted) return;
      setState(() {
        _products = products;
        _error = null;
        _isLoading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString().replaceFirst('Exception: ', '');
        _isLoading = false;
      });
    }
  }

  Future<void> _open(Widget sheet) async {
    if (await showProductSheet(context, sheet)) await _load();
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final query = _query.trim().toLowerCase();
    final shown = [
      for (final p in _products)
        if ((_group == null || p.group == _group) && (query.isEmpty || (!p.nameHidden && p.name.toLowerCase().contains(query)))) p,
    ];
    final lowCount = _products.where((p) => p.level != StockLevel.normal).length;

    return SafeArea(
      bottom: false,
      child: RefreshIndicator(
        onRefresh: _load,
        color: t.primary,
        child: ListView(
          // Bottom space keeps the last card clear of the floating menu (UI_GUIDE §6).
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 104),
          children: [
            Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(lowCount == 0 ? 'ยอดคงเหลือในฟาร์ม' : 'ใกล้หมดหรือติดลบ $lowCount รายการ', style: text.bodySmall),
                      Text('สินค้าและคลัง', style: text.headlineSmall),
                    ],
                  ),
                ),
                FilledButton.icon(
                  onPressed: () => _open(const ProductFormSheet()),
                  icon: const Icon(Icons.add, size: 18),
                  label: const Text('เพิ่ม'),
                  style: FilledButton.styleFrom(minimumSize: const Size(0, 44)),
                ),
              ],
            ),
            const SizedBox(height: 12),
            TextField(
              decoration: const InputDecoration(hintText: 'ค้นหาสินค้า', prefixIcon: Icon(Icons.search)),
              onChanged: (v) => setState(() => _query = v),
            ),
            const SizedBox(height: 10),
            Wrap(
              spacing: 8,
              runSpacing: 4,
              children: [
                for (final group in <ProductGroup?>[null, ...ProductGroup.values])
                  ChoiceChip(
                    label: Text(group?.label ?? 'ทั้งหมด'),
                    selected: _group == group,
                    onSelected: (_) => setState(() => _group = group),
                  ),
              ],
            ),
            const SizedBox(height: 12),
            if (_isLoading)
              const Padding(
                padding: EdgeInsets.all(48),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (_error != null)
              ErrorCard(message: _error!, onRetry: _load)
            else if (shown.isEmpty)
              AppCard(
                child: Text(
                  _products.isEmpty ? 'ยังไม่มีรายการ กด "เพิ่ม" เพื่อเริ่มบันทึกของในคลัง' : 'ไม่พบรายการที่ค้นหา',
                  style: text.bodyMedium?.copyWith(color: t.muted),
                  textAlign: TextAlign.center,
                ),
              )
            else
              AppCard(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Column(
                  children: [
                    for (final (i, p) in shown.indexed) ...[
                      if (i > 0) const Divider(indent: 66),
                      _ProductRow(product: p, onTap: () => _open(ProductActionsSheet(product: p))),
                    ],
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _ProductRow extends StatelessWidget {
  const _ProductRow({required this.product, required this.onTap});

  final Product product;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final produce = product.group == ProductGroup.produce;
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        child: Row(
          children: [
            Container(
              width: 38,
              height: 38,
              decoration: BoxDecoration(color: produce ? t.green1 : t.sand, borderRadius: AppRadius.tile),
              child: Icon(
                switch (product.group) {
                  ProductGroup.produce => Icons.eco_outlined,
                  ProductGroup.input => Icons.science_outlined,
                  ProductGroup.material => Icons.inventory_2_outlined,
                },
                size: 20,
                color: produce ? t.accent : t.sandInk,
              ),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  ProductName(product, style: text.titleMedium),
                  const SizedBox(height: 2),
                  Text(product.categoryLabel, style: text.bodySmall),
                ],
              ),
            ),
            const SizedBox(width: 8),
            Column(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Text(
                  '${formatQuantity(product.onHand)} ${product.unit}',
                  style: TextStyle(fontFamily: AppFonts.display, fontSize: 17, fontWeight: FontWeight.w700, color: t.ink),
                ),
                if (product.level != StockLevel.normal) ...[
                  const SizedBox(height: 4),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                    decoration: BoxDecoration(color: t.warnBg, borderRadius: const BorderRadius.all(Radius.circular(10))),
                    child: Text(
                      product.level == StockLevel.negative ? 'ติดลบ' : 'ใกล้หมด',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: product.level == StockLevel.negative ? t.low : t.warnInk,
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ],
        ),
      ),
    );
  }
}
