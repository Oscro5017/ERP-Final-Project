import 'package:erp_oganic_farm/models/sales_order.dart';
import 'package:flutter_test/flutter_test.dart';

Map<String, dynamic> line(int id, {double qty = 10, double sent = 0, String date = '2026-12-20', String status = 'waiting'}) => {
  'id': id,
  'product_id': id,
  'product_name': 'กรีนโอ๊ค',
  'crop_name': 'Green Oak',
  'quantity': qty,
  'unit': 'kg',
  'delivery_date': date,
  'planting_status': status,
  'delivered_quantity': sent,
  'unit_price': '30.00',
  'has_price': true,
};

Map<String, dynamic> order({String status = 'open', List<Map<String, dynamic>>? lines, bool masked = false}) => {
  'id': 3,
  'order_no': 'SO-261213-001',
  'customer_id': 2,
  'customer_name': 'ตลาดจริงใจ',
  'order_date': '2026-12-13',
  'safety_days': 2,
  'delivery_location': null,
  'note': null,
  'status': status,
  'lines': lines ?? [line(1), line(2)],
  'is_masked': masked,
  'decrypt_failed': false,
};

void main() {
  test('reads an API order', () {
    final o = SalesOrder.fromJson(order());
    expect(o.orderNo, 'SO-261213-001');
    expect(o.lines, hasLength(2));
    expect(o.lines.first.unitPrice, '30.00');
    expect(o.isOpen, isTrue);
    expect(o.statusLabel, 'เปิดอยู่');
  });

  test('remaining is what is left to send and never negative', () {
    expect(OrderLine.fromJson(line(1, qty: 10, sent: 4)).remaining, 6);
    expect(OrderLine.fromJson(line(1, qty: 10, sent: 12)).remaining, 0);
  });

  test('next delivery ignores lines that are already fully sent', () {
    final o = SalesOrder.fromJson(
      order(lines: [line(1, date: '2026-12-18', qty: 5, sent: 5), line(2, date: '2026-12-25'), line(3, date: '2026-12-22')]),
    );
    expect(o.outstanding.map((l) => l.id), [2, 3]);
    expect(o.nextDelivery, '2026-12-22');
  });

  test('next delivery is null when everything is sent', () {
    final o = SalesOrder.fromJson(order(lines: [line(1, qty: 5, sent: 5)]));
    expect(o.nextDelivery, isNull);
  });

  test('every planting status the API can send has a Thai label', () {
    for (final s in ['unmapped', 'not_required', 'waiting', 'late', 'ready', 'planted', 'covered', 'manual', 'delivered']) {
      final (label, _) = OrderLine.fromJson(line(1, status: s)).planting;
      expect(label, isNot(s));
    }
    expect(OrderLine.fromJson(line(1, status: 'late')).planting.$2, PlantingTone.alert);
  });

  test('the closed status is labelled for orders delivered short', () {
    expect(SalesOrder.fromJson(order(status: 'closed')).statusLabel, 'ปิด (ส่งไม่ครบ)');
  });
}
