import 'package:flutter/material.dart';

import '../models/product.dart';
import '../services/api_service.dart';
import '../theme/app_theme.dart';
import '../widgets/app_ui.dart';
import '../widgets/sheet_kit.dart';

Future<bool> showProductSheet(BuildContext context, Widget sheet) => showAppSheet(context, sheet);

/// Item name, or the masked chip for the developer role.
class ProductName extends StatelessWidget {
  const ProductName(this.product, {super.key, this.style});

  final Product product;
  final TextStyle? style;

  @override
  Widget build(BuildContext context) => product.nameHidden
      ? Align(alignment: Alignment.centerLeft, child: MaskedText(product.name))
      : Text(product.name, style: style);
}

/// Shown when an item is tapped: choose what to do with it.
class ProductActionsSheet extends StatelessWidget {
  const ProductActionsSheet({super.key, required this.product});

  final Product product;

  Future<void> _open(BuildContext context, Widget sheet) async {
    final saved = await showProductSheet(context, sheet);
    if (saved && context.mounted) Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return SheetFrame(
      children: [
        ProductName(product, style: text.titleLarge),
        const SizedBox(height: 4),
        Text('คงเหลือ ${formatQuantity(product.onHand)} ${product.unit}', style: text.bodySmall),
        const SizedBox(height: 16),
        FilledButton.icon(
          onPressed: () => _open(context, AdjustStockSheet(product: product)),
          icon: const Icon(Icons.scale_outlined),
          label: const Text('ปรับยอดตามที่นับได้'),
        ),
        const SizedBox(height: 10),
        OutlinedButton.icon(
          onPressed: () => _open(context, ProductFormSheet(product: product)),
          icon: const Icon(Icons.edit_outlined),
          label: const Text('แก้ไขรายการ'),
        ),
      ],
    );
  }
}

class AdjustStockSheet extends StatefulWidget {
  const AdjustStockSheet({super.key, required this.product});

  final Product product;

  @override
  State<AdjustStockSheet> createState() => _AdjustStockSheetState();
}

class _AdjustStockSheetState extends State<AdjustStockSheet> with SheetSave {
  late final _counted = TextEditingController(
    // A negative balance is a recording mistake; a physical count starts from zero.
    text: formatQuantity(widget.product.onHand < 0 ? 0 : widget.product.onHand).replaceAll(',', ''),
  );
  final _note = TextEditingController();

  @override
  void dispose() {
    _counted.dispose();
    _note.dispose();
    super.dispose();
  }

  void _submit() {
    final counted = double.tryParse(_counted.text.trim());
    if (counted == null || !counted.isFinite || counted < 0) {
      setState(() => error = 'จำนวนที่นับได้ต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
      return;
    }
    final note = _note.text.trim();
    save(() => ApiService.adjustProduct(widget.product.id, counted: counted, note: note.isEmpty ? null : note));
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final p = widget.product;
    final counted = double.tryParse(_counted.text.trim());
    final diff = counted == null || counted < 0 ? null : counted - p.onHand;
    return SheetFrame(
      children: [
        Text('ปรับยอดสต็อก', style: text.titleLarge),
        const SizedBox(height: 4),
        ProductName(p, style: text.bodySmall),
        Text('คงเหลือในระบบ ${formatQuantity(p.onHand)} ${p.unit}', style: text.bodySmall),
        const SizedBox(height: 16),
        TextField(
          key: const Key('counted'),
          controller: _counted,
          enabled: !saving,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: InputDecoration(labelText: 'จำนวนที่นับได้จริง', suffixText: p.unit),
          onChanged: (_) => setState(() => error = null),
        ),
        if (diff != null) ...[
          const SizedBox(height: 8),
          Text(
            'ผลต่างจากยอดเดิม ${diff > 0 ? '+' : ''}${formatQuantity(diff)} ${p.unit}',
            style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: diff < 0 ? t.low : t.accent),
          ),
        ],
        const SizedBox(height: 12),
        TextField(
          controller: _note,
          enabled: !saving,
          maxLength: 500,
          decoration: const InputDecoration(labelText: 'หมายเหตุ (ไม่บังคับ)', counterText: ''),
        ),
        ...saveRow(context, _submit),
      ],
    );
  }
}

/// Add an item, or edit one when [product] is given.
class ProductFormSheet extends StatefulWidget {
  const ProductFormSheet({super.key, this.product});

  final Product? product;

  @override
  State<ProductFormSheet> createState() => _ProductFormSheetState();
}

class _ProductFormSheetState extends State<ProductFormSheet> with SheetSave {
  late String _category = widget.product?.category ?? 'vegetable';
  // A masked name is ciphertext: never put it in a field, so it can't be saved back.
  late final _name = TextEditingController(text: widget.product?.nameHidden ?? true ? '' : widget.product!.name);
  late final _unit = TextEditingController(text: widget.product?.unit ?? '');
  late final _reorder = TextEditingController(
    text: widget.product?.reorderPoint == null ? '' : formatQuantity(widget.product!.reorderPoint!).replaceAll(',', ''),
  );

  bool get _nameLocked => widget.product?.nameHidden ?? false;

  @override
  void dispose() {
    _name.dispose();
    _unit.dispose();
    _reorder.dispose();
    super.dispose();
  }

  void _submit() {
    final name = _name.text.trim();
    final unit = _unit.text.trim();
    final reorderText = _reorder.text.trim();
    final reorder = double.tryParse(reorderText);
    String? problem;
    if ((!_nameLocked && name.isEmpty) || unit.isEmpty) {
      problem = 'กรอกชื่อและหน่วยนับ';
    } else if (reorderText.isNotEmpty && (reorder == null || !reorder.isFinite || reorder < 0)) {
      problem = 'จุดสั่งซื้อต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป';
    }
    if (problem != null) {
      setState(() => error = problem);
      return;
    }
    final body = {'category': _category, 'unit': unit, 'reorder_point': reorder, if (!_nameLocked) 'name': name};
    final product = widget.product;
    save(() => product == null ? ApiService.createProduct(body) : ApiService.updateProduct(product.id, body));
  }

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return SheetFrame(
      children: [
        Text(widget.product == null ? 'เพิ่มรายการ' : 'แก้ไขรายการ', style: text.titleLarge),
        const SizedBox(height: 16),
        DropdownButtonFormField<String>(
          initialValue: _category,
          decoration: const InputDecoration(labelText: 'ประเภท'),
          items: [for (final e in productCategoryLabels.entries) DropdownMenuItem(value: e.key, child: Text(e.value))],
          onChanged: saving ? null : (v) => setState(() => _category = v ?? _category),
        ),
        const SizedBox(height: 12),
        if (_nameLocked) ...[
          ProductName(widget.product!),
          const SizedBox(height: 4),
          Text('ชื่อถูกเข้ารหัส แก้ไขในสิทธิ์นี้ไม่ได้', style: text.bodySmall),
        ] else
          TextField(
            controller: _name,
            enabled: !saving,
            maxLength: 160,
            decoration: const InputDecoration(labelText: 'ชื่อ', counterText: ''),
          ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _unit,
                enabled: !saving,
                maxLength: 80,
                decoration: const InputDecoration(labelText: 'หน่วยนับ', hintText: 'กก., ถุง', counterText: ''),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: TextField(
                controller: _reorder,
                enabled: !saving,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: const InputDecoration(labelText: 'จุดสั่งซื้อ', hintText: 'ไม่ระบุ'),
              ),
            ),
          ],
        ),
        ...saveRow(context, _submit),
      ],
    );
  }
}
