import 'package:flutter/material.dart';

import '../models/customer.dart';
import '../models/product.dart';
import '../models/sales_order.dart';
import '../theme/app_theme.dart';
import '../widgets/app_ui.dart';
import '../widgets/sheet_kit.dart';
import 'orders_screen.dart';

String _plain(double v) => formatQuantity(v).replaceAll(',', '');

/// Send goods against an order: one stock document for the quantities typed here.
class DeliverOrderSheet extends StatefulWidget {
  const DeliverOrderSheet({super.key, required this.order, required this.gateway});

  final SalesOrder order;
  final OrdersGateway gateway;

  @override
  State<DeliverOrderSheet> createState() => _DeliverOrderSheetState();
}

class _DeliverOrderSheetState extends State<DeliverOrderSheet> with SheetSave {
  late final Map<int, TextEditingController> _qty = {
    for (final l in widget.order.outstanding) l.id: TextEditingController(text: _plain(l.remaining)),
  };
  late final Map<int, TextEditingController> _price = {for (final l in widget.order.outstanding) l.id: TextEditingController()};
  bool _recordIncome = true;

  @override
  void dispose() {
    for (final c in [..._qty.values, ..._price.values]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _submit() async {
    final lines = <Map<String, dynamic>>[];
    for (final line in widget.order.outstanding) {
      final qty = double.tryParse(_qty[line.id]!.text.trim().isEmpty ? '0' : _qty[line.id]!.text.trim());
      if (qty == null || !qty.isFinite || qty < 0) {
        setState(() => error = 'จำนวนส่งต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
        return;
      }
      if (qty == 0) continue;
      if (qty > line.remaining + 0.0005) {
        setState(() => error = 'ส่งเกินที่ค้างอยู่ (ค้าง ${formatQuantity(line.remaining)} ${line.unit})');
        return;
      }
      final priceText = _price[line.id]!.text.trim();
      final price = priceText.isEmpty ? null : double.tryParse(priceText);
      if (priceText.isNotEmpty && (price == null || !price.isFinite || price < 0)) {
        setState(() => error = 'ราคาต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
        return;
      }
      lines.add({'line_id': line.id, 'quantity': qty, if (price != null) 'unit_price': price else 'use_order_price': true});
    }
    if (lines.isEmpty) {
      setState(() => error = 'ใส่จำนวนที่ส่งอย่างน้อย 1 รายการ');
      return;
    }
    final sure = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text('ยืนยันส่งของ ${widget.order.orderNo}?'),
        content: Text('ระบบจะตัดสต็อกในคลัง${_recordIncome ? ' และบันทึกรายรับ' : ''}'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('กลับไปแก้')),
          FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('ยืนยันส่งของ')),
        ],
      ),
    );
    if (sure != true || !mounted) return;
    await save(
      () => widget.gateway.deliver(widget.order.id, {'lines': lines, 'record_finance': _recordIncome, 'close_when_complete': true}),
    );
  }

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final order = widget.order;
    return SheetFrame(
      children: [
        Text('ส่งของ', style: text.titleLarge),
        const SizedBox(height: 4),
        if (order.nameHidden)
          Align(alignment: Alignment.centerLeft, child: MaskedText(order.customerName))
        else
          Text('${order.orderNo} · ${order.customerName}', style: text.bodySmall),
        const SizedBox(height: 4),
        Text('ใส่ 0 หรือเว้นว่างถ้ารายการนั้นยังไม่ส่ง', style: text.bodySmall),
        for (final line in order.outstanding) ...[
          const SizedBox(height: 16),
          Text(order.isMasked ? (line.cropName ?? 'สินค้า (ปิดบัง)') : line.productName, style: text.titleMedium),
          Text(
            'ค้างส่ง ${formatQuantity(line.remaining)} ${line.unit}'
            '${line.hasPrice && !order.isMasked ? ' · ราคาตามออเดอร์ ฿${formatQuantity(double.tryParse(line.unitPrice ?? '') ?? 0)}/${line.unit}' : ''}',
            style: text.bodySmall,
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: TextField(
                  key: Key('deliver-${line.id}'),
                  controller: _qty[line.id],
                  enabled: !saving,
                  keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  decoration: InputDecoration(labelText: 'ส่งครั้งนี้', suffixText: line.unit),
                  onChanged: (_) => setState(() => error = null),
                ),
              ),
              // Agreed prices are ciphertext for the developer role: the server applies them, so no field.
              if (!order.isMasked) ...[
                const SizedBox(width: 10),
                Expanded(
                  child: TextField(
                    key: Key('price-${line.id}'),
                    controller: _price[line.id],
                    enabled: !saving,
                    keyboardType: const TextInputType.numberWithOptions(decimal: true),
                    decoration: InputDecoration(labelText: 'ราคา/${line.unit}', hintText: 'ถ้าต่างจากออเดอร์'),
                    onChanged: (_) => setState(() => error = null),
                  ),
                ),
              ],
            ],
          ),
        ],
        const SizedBox(height: 12),
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: const Text('บันทึกเป็นรายรับ'),
          value: _recordIncome,
          onChanged: saving ? null : (v) => setState(() => _recordIncome = v),
        ),
        ...saveRow(context, _submit, label: 'บันทึกการส่ง'),
      ],
    );
  }
}

class _LineDraft {
  int? productId;
  final quantity = TextEditingController();
  final price = TextEditingController();
  DateTime? date;

  void dispose() {
    quantity.dispose();
    price.dispose();
  }
}

/// New order. Editing an existing order is still done on the web.
class OrderFormSheet extends StatefulWidget {
  const OrderFormSheet({super.key, required this.gateway});

  final OrdersGateway gateway;

  @override
  State<OrderFormSheet> createState() => _OrderFormSheetState();
}

class _OrderFormSheetState extends State<OrderFormSheet> with SheetSave {
  List<Customer> _customers = [];
  List<Product> _products = [];
  bool _loading = true;
  int? _customerId;
  final _lines = [_LineDraft()];
  bool _allItems = false;
  bool _autoPlanting = true;
  final _safety = TextEditingController(text: '0');
  final _location = TextEditingController();
  final _note = TextEditingController();

  @override
  void initState() {
    super.initState();
    _loadLookups();
  }

  Future<void> _loadLookups() async {
    try {
      final customers = await widget.gateway.customers();
      final products = await widget.gateway.products();
      if (!mounted) return;
      setState(() {
        _customers = customers;
        _products = products;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        error = e.toString().replaceFirst('Exception: ', '');
        _loading = false;
      });
    }
  }

  @override
  void dispose() {
    for (final l in _lines) {
      l.dispose();
    }
    _safety.dispose();
    _location.dispose();
    _note.dispose();
    super.dispose();
  }

  Product? _product(int? id) => id == null ? null : _products.where((p) => p.id == id).firstOrNull;

  Future<void> _pickDate(_LineDraft line) async {
    final today = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: line.date ?? today,
      firstDate: DateTime(today.year, today.month, today.day),
      lastDate: DateTime(today.year + 2),
    );
    if (picked != null && mounted) setState(() => line.date = picked);
  }

  static String _iso(DateTime d) => '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

  void _submit() {
    if (_customerId == null) {
      setState(() => error = 'เลือกลูกค้า');
      return;
    }
    final lines = <Map<String, dynamic>>[];
    for (final (i, l) in _lines.indexed) {
      final qty = double.tryParse(l.quantity.text.trim());
      if (l.productId == null || l.date == null || qty == null || !qty.isFinite || qty <= 0) {
        setState(() => error = 'รายการที่ ${i + 1}: เลือกสินค้า ใส่จำนวนที่มากกว่า 0 และเลือกวันส่ง');
        return;
      }
      final priceText = l.price.text.trim();
      final price = priceText.isEmpty ? null : double.tryParse(priceText);
      if (priceText.isNotEmpty && (price == null || !price.isFinite || price < 0)) {
        setState(() => error = 'รายการที่ ${i + 1}: ราคาต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
        return;
      }
      lines.add({
        'product_id': l.productId,
        'quantity': qty,
        'unit': _product(l.productId)?.unit,
        'delivery_date': _iso(l.date!),
        'unit_price': ?price,
      });
    }
    final safety = int.tryParse(_safety.text.trim().isEmpty ? '0' : _safety.text.trim());
    if (safety == null || safety < 0 || safety > 60) {
      setState(() => error = 'วันเผื่อต้องเป็นจำนวนเต็ม 0 ถึง 60');
      return;
    }
    save(
      () => widget.gateway.create({
        'customer_id': _customerId,
        'safety_days': safety,
        if (_location.text.trim().isNotEmpty) 'delivery_location': _location.text.trim(),
        if (_note.text.trim().isNotEmpty) 'note': _note.text.trim(),
        'auto_planting': _autoPlanting,
        'lines': lines,
      }),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    if (_loading) {
      return const SheetFrame(
        children: [
          Padding(
            padding: EdgeInsets.all(40),
            child: Center(child: CircularProgressIndicator()),
          ),
        ],
      );
    }
    return SheetFrame(
      children: [
        Text('เพิ่มออเดอร์', style: text.titleLarge),
        const SizedBox(height: 16),
        DropdownButtonFormField<int>(
          key: const Key('customer'),
          initialValue: _customerId,
          isExpanded: true,
          decoration: const InputDecoration(labelText: 'ลูกค้า'),
          items: [
            for (final c in _customers)
              DropdownMenuItem(value: c.id, child: Text(c.isMasked || c.decryptFailed ? 'ลูกค้า #${c.id} (ปิดบัง)' : c.name)),
          ],
          onChanged: saving ? null : (v) => setState(() {
            _customerId = v;
            error = null;
          }),
        ),
        for (final (i, line) in _lines.indexed) ...[
          const SizedBox(height: 14),
          Container(
            key: ObjectKey(line),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(border: Border.all(color: t.border), borderRadius: AppRadius.input),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Expanded(child: Text('รายการที่ ${i + 1}', style: text.titleMedium)),
                    if (_lines.length > 1)
                      IconButton(
                        tooltip: 'ลบรายการที่ ${i + 1}',
                        icon: const Icon(Icons.delete_outline),
                        onPressed: saving
                            ? null
                            : () => setState(() {
                                _lines.removeAt(i).dispose();
                              }),
                      ),
                  ],
                ),
                const SizedBox(height: 8),
                DropdownButtonFormField<int>(
                  key: Key('product-$i'),
                  initialValue: line.productId,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'สินค้า'),
                  items: [
                    for (final p in _products)
                      if (_allItems || p.category == 'vegetable' || p.id == line.productId)
                        DropdownMenuItem(value: p.id, child: Text(p.nameHidden ? '${p.categoryLabel} #${p.id}' : p.name)),
                  ],
                  onChanged: saving ? null : (v) => setState(() {
                    line.productId = v;
                    error = null;
                  }),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: line.quantity,
                        enabled: !saving,
                        keyboardType: const TextInputType.numberWithOptions(decimal: true),
                        decoration: InputDecoration(labelText: 'จำนวน', suffixText: _product(line.productId)?.unit),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: TextField(
                        controller: line.price,
                        enabled: !saving,
                        keyboardType: const TextInputType.numberWithOptions(decimal: true),
                        decoration: const InputDecoration(labelText: 'ราคา/หน่วย', hintText: 'ไม่บังคับ'),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                OutlinedButton.icon(
                  onPressed: saving ? null : () => _pickDate(line),
                  icon: const Icon(Icons.calendar_today_outlined, size: 18),
                  label: Text(line.date == null ? 'เลือกวันส่ง' : 'วันส่ง ${shortThaiDate(_iso(line.date!))} ${line.date!.year + 543}'),
                ),
              ],
            ),
          ),
        ],
        const SizedBox(height: 10),
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton.icon(
            onPressed: saving ? null : () => setState(() => _lines.add(_LineDraft())),
            icon: const Icon(Icons.add, size: 18),
            label: const Text('เพิ่มรายการ'),
          ),
        ),
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: const Text('แสดงของทุกประเภท'),
          subtitle: const Text('ปกติแสดงเฉพาะผัก'),
          value: _allItems,
          onChanged: saving ? null : (v) => setState(() => _allItems = v),
        ),
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: const Text('ให้ระบบสร้างกิจกรรมเพาะ'),
          subtitle: const Text('คำนวณวันเพาะช้าที่สุดให้จากวันส่ง'),
          value: _autoPlanting,
          onChanged: saving ? null : (v) => setState(() => _autoPlanting = v),
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _safety,
          enabled: !saving,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'เผื่อเวลาก่อนวันส่ง (วัน)'),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _location,
          enabled: !saving,
          maxLength: 500,
          decoration: const InputDecoration(labelText: 'สถานที่ส่ง', counterText: ''),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _note,
          enabled: !saving,
          maxLength: 1000,
          decoration: const InputDecoration(labelText: 'หมายเหตุ', counterText: ''),
        ),
        ...saveRow(context, _submit, label: 'บันทึกออเดอร์'),
      ],
    );
  }
}
