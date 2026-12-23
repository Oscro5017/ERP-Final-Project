import 'package:erp_oganic_farm/models/customer.dart';
import 'package:erp_oganic_farm/models/product.dart';
import 'package:erp_oganic_farm/models/sales_order.dart';
import 'package:erp_oganic_farm/screens/orders_screen.dart';
import 'package:erp_oganic_farm/theme/app_theme.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

SalesOrder order(
  int id, {
  String status = 'open',
  String customer = 'ตลาดจริงใจ',
  bool masked = false,
  List<OrderLine>? lines,
}) => SalesOrder(
  id: id,
  orderNo: 'SO-$id',
  customerId: 2,
  customerName: customer,
  orderDate: '2026-12-13',
  status: status,
  isMasked: masked,
  lines:
      lines ??
      const [
        OrderLine(
          id: 11,
          productId: 1,
          productName: 'กรีนโอ๊ค',
          quantity: 10,
          deliveredQuantity: 4,
          unit: 'kg',
          deliveryDate: '2026-12-20',
          plantingStatus: 'waiting',
          unitPrice: '30.00',
          hasPrice: true,
        ),
      ],
);

class Calls {
  final loaded = <String?>[];
  final delivered = <(int, Map<String, dynamic>)>[];
  final closed = <(int, String)>[];
  final created = <Map<String, dynamic>>[];
}

OrdersGateway gateway(Calls calls, List<SalesOrder> orders) => OrdersGateway(
  load: (status) async {
    calls.loaded.add(status);
    return [for (final o in orders) if (status == null || o.status == status) o];
  },
  create: (body) async => calls.created.add(body),
  deliver: (id, body) async => calls.delivered.add((id, body)),
  close: (id, status) async => calls.closed.add((id, status)),
  customers: () async => [const Customer(id: 2, name: 'ตลาดจริงใจ', contact: '')],
  products: () async => [
    const Product(id: 1, name: 'กรีนโอ๊ค', category: 'vegetable', unit: 'kg', onHand: 5),
    const Product(id: 9, name: 'ปุ๋ย A', category: 'fertilizer', unit: 'ลิตร', onHand: 5),
  ],
);

Future<void> pumpOrders(WidgetTester tester, Calls calls, List<SalesOrder> orders) async {
  tester.view.physicalSize = const Size(1080, 2400);
  tester.view.devicePixelRatio = 2.5;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    MaterialApp(
      theme: AppTheme.light,
      home: Scaffold(body: OrdersScreen(gateway: gateway(calls, orders))),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('lists open orders first with customer, status and what is left to send', (tester) async {
    final calls = Calls();
    await pumpOrders(tester, calls, [order(1), order(2, status: 'delivered')]);
    expect(calls.loaded, ['open']);
    expect(find.text('SO-1 · ตลาดจริงใจ'), findsOneWidget);
    expect(find.text('SO-2 · ตลาดจริงใจ'), findsNothing);
    expect(find.textContaining('10 kg'), findsOneWidget);
    expect(find.textContaining('ส่งแล้ว 4'), findsOneWidget);
    expect(find.text('รอเพาะ'), findsOneWidget);
  });

  testWidgets('a status chip reloads with that status; "ทั้งหมด" loads every order', (tester) async {
    final calls = Calls();
    await pumpOrders(tester, calls, [order(1), order(2, status: 'delivered')]);
    await tester.tap(find.widgetWithText(ChoiceChip, 'ส่งแล้ว'));
    await tester.pumpAndSettle();
    expect(calls.loaded.last, 'delivered');
    expect(find.text('SO-2 · ตลาดจริงใจ'), findsOneWidget);
    // Orders that are no longer open have no delivery button.
    expect(find.text('ส่งของ'), findsNothing);

    await tester.tap(find.widgetWithText(ChoiceChip, 'ทั้งหมด'));
    await tester.pumpAndSettle();
    expect(calls.loaded.last, isNull);
  });

  testWidgets('masked customer names and prices are never shown', (tester) async {
    final calls = Calls();
    await pumpOrders(tester, calls, [
      order(
        1,
        customer: 'gAAAAABsecretcipher123456',
        masked: true,
        lines: const [
          OrderLine(
            id: 11,
            productId: 1,
            productName: 'กรีนโอ๊ค',
            quantity: 10,
            unit: 'kg',
            deliveryDate: '2026-12-20',
            plantingStatus: 'waiting',
            unitPrice: 'gAAAAAByyyyyyyyyyyy',
            hasPrice: true,
          ),
        ],
      ),
    ]);
    expect(find.textContaining('gAAAAABsecretcipher123456'), findsNothing);
    expect(find.textContaining('gAAAAAByyyyyyyyyyyy'), findsNothing);
  });

  testWidgets('delivery form starts from what is left and rejects more than that', (tester) async {
    final calls = Calls();
    await pumpOrders(tester, calls, [order(1)]);
    await tester.tap(find.text('ส่งของ'));
    await tester.pumpAndSettle();
    final field = find.byKey(const Key('deliver-11'));
    expect(tester.widget<TextField>(field).controller!.text, '6');

    await tester.enterText(field, '7');
    await tester.tap(find.text('บันทึกการส่ง'));
    await tester.pumpAndSettle();
    expect(find.text('ส่งเกินที่ค้างอยู่ (ค้าง 6 kg)'), findsOneWidget);
    expect(calls.delivered, isEmpty);
  });

  testWidgets('delivery asks for confirmation, then posts the quantities and uses the order price', (tester) async {
    final calls = Calls();
    await pumpOrders(tester, calls, [order(1)]);
    await tester.tap(find.text('ส่งของ'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('deliver-11')), '5');
    await tester.tap(find.text('บันทึกการส่ง'));
    await tester.pumpAndSettle();

    expect(find.textContaining('ตัดสต็อก'), findsOneWidget);
    expect(calls.delivered, isEmpty);
    await tester.tap(find.text('ยืนยันส่งของ'));
    await tester.pumpAndSettle();

    expect(calls.delivered, hasLength(1));
    final (id, body) = calls.delivered.single;
    expect(id, 1);
    expect(body['record_finance'], isTrue);
    expect(body['close_when_complete'], isTrue);
    expect(body['lines'], [
      {'line_id': 11, 'quantity': 5.0, 'use_order_price': true},
    ]);
    // The list is reloaded after saving.
    expect(calls.loaded.length, 2);
  });

  testWidgets('a typed price overrides the order price; a line left at 0 is not sent', (tester) async {
    final calls = Calls();
    await pumpOrders(tester, calls, [
      order(
        1,
        lines: const [
          OrderLine(id: 11, productId: 1, productName: 'กรีนโอ๊ค', quantity: 10, unit: 'kg', deliveryDate: '2026-12-20', plantingStatus: 'waiting', unitPrice: '30.00', hasPrice: true),
          OrderLine(id: 12, productId: 2, productName: 'เรดโอ๊ค', quantity: 5, unit: 'kg', deliveryDate: '2026-12-20', plantingStatus: 'waiting'),
        ],
      ),
    ]);
    await tester.tap(find.text('ส่งของ'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('price-11')), '35');
    await tester.enterText(find.byKey(const Key('deliver-12')), '0');
    await tester.tap(find.text('บันทึกการส่ง'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('ยืนยันส่งของ'));
    await tester.pumpAndSettle();

    expect(calls.delivered.single.$2['lines'], [
      {'line_id': 11, 'quantity': 10.0, 'unit_price': 35.0},
    ]);
  });

  testWidgets('closing or cancelling asks first and says it cannot be undone', (tester) async {
    final calls = Calls();
    await pumpOrders(tester, calls, [order(1)]);
    await tester.tap(find.byTooltip('เมนูออเดอร์'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('ยกเลิกออเดอร์'));
    await tester.pumpAndSettle();
    expect(find.textContaining('เปิดกลับไม่ได้'), findsOneWidget);
    expect(calls.closed, isEmpty);

    await tester.tap(find.text('ยกเลิกออเดอร์').last);
    await tester.pumpAndSettle();
    expect(calls.closed, [(1, 'cancelled')]);
  });

  testWidgets('new order form asks for a customer and a delivery date before saving', (tester) async {
    final calls = Calls();
    await pumpOrders(tester, calls, [order(1)]);
    await tester.tap(find.text('เพิ่ม'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('บันทึกออเดอร์'));
    await tester.pumpAndSettle();
    expect(find.text('เลือกลูกค้า'), findsOneWidget);
    expect(calls.created, isEmpty);
  });

  testWidgets('new order form only lists produce until all items are shown', (tester) async {
    final calls = Calls();
    await pumpOrders(tester, calls, [order(1)]);
    await tester.tap(find.text('เพิ่ม'));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('product-0')));
    await tester.pumpAndSettle();
    expect(find.text('กรีนโอ๊ค').hitTestable(), findsWidgets);
    expect(find.text('ปุ๋ย A'), findsNothing);
  });
}
