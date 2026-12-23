import 'package:flutter/material.dart';

import '../models/customer.dart';
import '../models/product.dart';
import '../models/sales_order.dart';
import '../services/api_service.dart';
import '../theme/app_theme.dart';
import '../widgets/app_ui.dart';
import '../widgets/sheet_kit.dart';
import 'order_sheets.dart';

/// Everything the orders screen asks of the server, so tests can swap it.
class OrdersGateway {
  const OrdersGateway({
    required this.load,
    required this.create,
    required this.deliver,
    required this.close,
    required this.customers,
    required this.products,
  });

  final Future<List<SalesOrder>> Function(String? status) load;
  final Future<void> Function(Map<String, dynamic> body) create;
  final Future<void> Function(int orderId, Map<String, dynamic> body) deliver;
  final Future<void> Function(int orderId, String status) close;
  final Future<List<Customer>> Function() customers;
  final Future<List<Product>> Function() products;

  static const live = OrdersGateway(
    load: ApiService.getSalesOrders,
    create: ApiService.createSalesOrder,
    deliver: ApiService.deliverSalesOrder,
    close: ApiService.closeSalesOrder,
    customers: ApiService.getCustomers,
    products: ApiService.getProducts,
  );
}

const _filters = <(String?, String)>[
  ('open', 'เปิดอยู่'),
  ('delivered', 'ส่งแล้ว'),
  ('cancelled', 'ยกเลิก'),
  ('closed', 'ส่งไม่ครบ'),
  (null, 'ทั้งหมด'),
];

/// Customer orders: what is left to send, send it, close or cancel, add a new order.
/// Editing an order and planting from it stay on the web for now.
class OrdersScreen extends StatefulWidget {
  const OrdersScreen({super.key, this.gateway = OrdersGateway.live});

  final OrdersGateway gateway;

  @override
  State<OrdersScreen> createState() => _OrdersScreenState();
}

class _OrdersScreenState extends State<OrdersScreen> {
  bool _isLoading = true;
  String? _error;
  List<SalesOrder> _orders = [];
  String? _status = 'open';
  String? _message;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final asked = _status;
    try {
      final orders = await widget.gateway.load(asked);
      if (!mounted || asked != _status) return;
      setState(() {
        _orders = orders;
        _error = null;
        _isLoading = false;
      });
    } catch (e) {
      if (!mounted || asked != _status) return;
      setState(() {
        _error = e.toString().replaceFirst('Exception: ', '');
        _isLoading = false;
      });
    }
  }

  void _filter(String? status) {
    setState(() {
      _status = status;
      _isLoading = true;
      _message = null;
    });
    _load();
  }

  Future<void> _open(Widget sheet, String doneMessage) async {
    if (await showAppSheet(context, sheet)) {
      setState(() => _message = doneMessage);
      await _load();
    }
  }

  Future<void> _close(SalesOrder order, String status) async {
    final cancel = status == 'cancelled';
    final label = cancel ? 'ยกเลิกออเดอร์' : 'ปิดออเดอร์';
    final sure = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text('$label ${order.orderNo}?'),
        content: Text(
          cancel
              ? 'กิจกรรมเพาะที่ยังค้างจะถูกลบ และเปิดกลับไม่ได้'
              : 'ปิดโดยไม่ตัดสต็อก กิจกรรมเพาะที่ยังค้างจะถูกลบ และเปิดกลับไม่ได้',
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('ไม่ทำ')),
          FilledButton(onPressed: () => Navigator.pop(context, true), child: Text(label)),
        ],
      ),
    );
    if (sure != true) return;
    try {
      await widget.gateway.close(order.id, status);
      if (mounted) setState(() => _message = '$label ${order.orderNo} แล้ว');
      await _load();
    } catch (e) {
      if (mounted) setState(() => _message = e.toString().replaceFirst('Exception: ', ''));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    return RefreshIndicator(
      onRefresh: _load,
      color: t.primary,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
        children: [
          Row(
            children: [
              Expanded(child: Text('บันทึกสินค้า ปริมาณ และวันส่ง', style: text.bodySmall)),
              FilledButton.icon(
                onPressed: () => _open(OrderFormSheet(gateway: widget.gateway), 'บันทึกออเดอร์แล้ว'),
                icon: const Icon(Icons.add, size: 18),
                label: const Text('เพิ่ม'),
                style: FilledButton.styleFrom(minimumSize: const Size(0, 44)),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 4,
            children: [
              for (final (status, label) in _filters)
                ChoiceChip(label: Text(label), selected: _status == status, onSelected: (_) => _filter(status)),
            ],
          ),
          if (_message != null) ...[
            const SizedBox(height: 10),
            AppCard(
              appear: false,
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              child: Text(_message!, style: text.bodySmall),
            ),
          ],
          const SizedBox(height: 12),
          if (_isLoading)
            const Padding(
              padding: EdgeInsets.all(48),
              child: Center(child: CircularProgressIndicator()),
            )
          else if (_error != null)
            ErrorCard(message: _error!, onRetry: _load)
          else if (_orders.isEmpty)
            AppCard(
              child: Text(
                'ไม่มีออเดอร์ในรายการนี้',
                style: text.bodyMedium?.copyWith(color: t.muted),
                textAlign: TextAlign.center,
              ),
            )
          else
            for (final order in _orders) ...[
              _OrderCard(
                order: order,
                onDeliver: () => _open(DeliverOrderSheet(order: order, gateway: widget.gateway), 'บันทึกการส่งของ ${order.orderNo} แล้ว'),
                onClose: (status) => _close(order, status),
              ),
              const SizedBox(height: 12),
            ],
        ],
      ),
    );
  }
}

class _OrderCard extends StatelessWidget {
  const _OrderCard({required this.order, required this.onDeliver, required this.onClose});

  final SalesOrder order;
  final VoidCallback onDeliver;
  final ValueChanged<String> onClose;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final next = order.nextDelivery;
    final subtitle = [
      'สั่ง ${shortThaiDate(order.orderDate)}',
      if (order.isOpen && next != null) 'ส่งครั้งถัดไป ${shortThaiDate(next)}',
      if (order.safetyDays > 0) 'เผื่อ ${order.safetyDays} วัน',
    ].join(' · ');
    return AppCard(
      padding: const EdgeInsets.fromLTRB(16, 14, 8, 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (order.nameHidden)
                      Wrap(
                        spacing: 8,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [Text(order.orderNo, style: text.titleMedium), MaskedText(order.customerName)],
                      )
                    else
                      Text('${order.orderNo} · ${order.customerName}', style: text.titleMedium),
                    const SizedBox(height: 2),
                    Text(subtitle, style: text.bodySmall),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              _Badge(order.statusLabel, order.isOpen ? _Look.good : (order.status == 'delivered' ? _Look.good : _Look.quiet)),
              if (order.isOpen)
                PopupMenuButton<String>(
                  tooltip: 'เมนูออเดอร์',
                  icon: Icon(Icons.more_vert, color: t.muted),
                  onSelected: onClose,
                  itemBuilder: (_) => const [
                    PopupMenuItem(value: 'delivered', child: Text('ปิดออเดอร์ (ไม่ตัดสต็อก)')),
                    PopupMenuItem(value: 'cancelled', child: Text('ยกเลิกออเดอร์')),
                  ],
                )
              else
                const SizedBox(width: 8),
            ],
          ),
          if (!order.nameHidden && ((order.deliveryLocation ?? '').isNotEmpty || (order.note ?? '').isNotEmpty)) ...[
            const SizedBox(height: 6),
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: Text(
                [
                  if ((order.deliveryLocation ?? '').isNotEmpty) 'ส่งที่ ${order.deliveryLocation}',
                  if ((order.note ?? '').isNotEmpty) order.note!,
                ].join(' · '),
                style: text.bodySmall,
              ),
            ),
          ],
          const SizedBox(height: 8),
          for (final line in order.lines) _LineRow(order: order, line: line),
          if (order.isOpen) ...[
            const SizedBox(height: 10),
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: FilledButton.icon(
                onPressed: order.outstanding.isEmpty ? null : onDeliver,
                icon: const Icon(Icons.local_shipping_outlined, size: 20),
                label: const Text('ส่งของ'),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _LineRow extends StatelessWidget {
  const _LineRow({required this.order, required this.line});

  final SalesOrder order;
  final OrderLine line;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final (label, tone) = line.planting;
    final name = order.isMasked ? (line.cropName ?? 'สินค้า (ปิดบัง)') : line.productName;
    return Padding(
      padding: const EdgeInsets.only(top: 8, right: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(name, style: text.bodyMedium?.copyWith(fontWeight: FontWeight.w600)),
                Text(
                  '${formatQuantity(line.quantity)} ${line.unit}${line.deliveredQuantity > 0 ? ' · ส่งแล้ว ${formatQuantity(line.deliveredQuantity)}' : ''}',
                  style: text.bodySmall,
                ),
                Text('วันส่ง ${shortThaiDate(line.deliveryDate)}', style: text.bodySmall),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              if (line.hasPrice)
                order.isMasked
                    ? MaskedAmount(style: TextStyle(fontSize: 13, color: t.muted))
                    : Text(
                        '฿${formatQuantity(double.tryParse(line.unitPrice ?? '') ?? 0)}/${line.unit}',
                        style: TextStyle(fontSize: 13, color: t.muted),
                      ),
              if (order.isOpen) ...[const SizedBox(height: 4), _Badge(label, _look(tone))],
            ],
          ),
        ],
      ),
    );
  }

  static _Look _look(PlantingTone tone) => switch (tone) {
    PlantingTone.quiet => _Look.quiet,
    PlantingTone.good => _Look.good,
    PlantingTone.warn => _Look.warn,
    PlantingTone.alert => _Look.alert,
  };
}

enum _Look { quiet, good, warn, alert }

class _Badge extends StatelessWidget {
  const _Badge(this.label, this.look);

  final String label;
  final _Look look;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final (bg, fg) = switch (look) {
      _Look.quiet => (t.track, t.muted),
      _Look.good => (t.green1, t.accent),
      _Look.warn => (t.warnBg, t.warnInk),
      _Look.alert => (t.warnBg, t.low),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
      decoration: BoxDecoration(color: bg, borderRadius: const BorderRadius.all(Radius.circular(10))),
      child: Text(label, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: fg)),
    );
  }
}
