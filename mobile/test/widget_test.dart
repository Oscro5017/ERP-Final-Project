import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:erp_oganic_farm/main.dart';
import 'package:erp_oganic_farm/providers/display_provider.dart';
import 'package:erp_oganic_farm/providers/theme_provider.dart';

void main() {
  testWidgets('ERP Organic Farm App smoke test', (WidgetTester tester) async {
    SharedPreferences.setMockInitialValues({});
    // Build our app and trigger a frame.
    await tester.pumpWidget(ErpOrganicFarmApp(themeProvider: ThemeProvider(), displayProvider: DisplayProvider()));
    await tester.pumpAndSettle();

    // Verify login screen or app loads
    expect(find.text('บ้านผักสดฟาร์ม'), findsOneWidget);
  });
}
