import 'package:erp_oganic_farm/models/product.dart';
import 'package:erp_oganic_farm/screens/stock_screen.dart';
import 'package:erp_oganic_farm/theme/app_theme.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

Product product(int id, String name, String category, {double onHand = 5, bool low = false, bool masked = false}) => Product(
  id: id,
  name: name,
  category: category,
  unit: 'กก.',
  onHand: onHand,
  isLow: low,
  isMasked: masked,
);

Future<void> pumpStock(WidgetTester tester, List<Product> products) async {
  await tester.pumpWidget(
    MaterialApp(
      theme: AppTheme.light,
      home: Scaffold(body: StockScreen(loadProducts: () async => products)),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  final items = [
    product(1, 'กรีนโอ๊ค', 'vegetable', onHand: 18.5),
    product(2, 'ปุ๋ยสูตร A', 'fertilizer', onHand: 2, low: true),
    product(3, 'ฟองน้ำเพาะ', 'other'),
  ];

  testWidgets('lists every item with its balance and low flag', (tester) async {
    await pumpStock(tester, items);
    expect(find.text('กรีนโอ๊ค'), findsOneWidget);
    expect(find.text('18.5 กก.'), findsOneWidget);
    expect(find.text('ใกล้หมด'), findsOneWidget);
  });

  testWidgets('filters by chip and by search text', (tester) async {
    await pumpStock(tester, items);
    await tester.tap(find.widgetWithText(ChoiceChip, 'ปุ๋ย/ยา'));
    await tester.pumpAndSettle();
    expect(find.text('ปุ๋ยสูตร A'), findsOneWidget);
    expect(find.text('กรีนโอ๊ค'), findsNothing);

    await tester.tap(find.widgetWithText(ChoiceChip, 'ทั้งหมด'));
    await tester.enterText(find.byType(TextField), 'ฟองน้ำ');
    await tester.pumpAndSettle();
    expect(find.text('ฟองน้ำเพาะ'), findsOneWidget);
    expect(find.text('กรีนโอ๊ค'), findsNothing);
  });

  testWidgets('tapping an item offers adjust and edit', (tester) async {
    await pumpStock(tester, items);
    await tester.tap(find.text('กรีนโอ๊ค'));
    await tester.pumpAndSettle();
    expect(find.text('ปรับยอดตามที่นับได้'), findsOneWidget);
    expect(find.text('แก้ไขรายการ'), findsOneWidget);
  });

  testWidgets('adjust form rejects a negative count', (tester) async {
    await pumpStock(tester, items);
    await tester.tap(find.text('กรีนโอ๊ค'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('ปรับยอดตามที่นับได้'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('counted')), '-1');
    await tester.tap(find.text('บันทึก'));
    await tester.pump();
    expect(find.text('จำนวนที่นับได้ต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป'), findsOneWidget);
  });

  testWidgets('masked names are never shown in full', (tester) async {
    await pumpStock(tester, [product(9, 'gAAAAABxyz123456789x7Qm', 'vegetable', masked: true)]);
    expect(find.text('gAAAAABxyz123456789x7Qm'), findsNothing);
  });
}
