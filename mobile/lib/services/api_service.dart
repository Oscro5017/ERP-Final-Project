import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../models/app_user.dart';
import '../models/crop_cycle.dart';
import '../models/cycle_record.dart';
import '../models/farm_option.dart';
import '../models/input_application.dart';
import '../models/product.dart';
import '../models/sales_order.dart';
import '../models/task_item.dart';
import '../models/weather.dart';
import '../models/customer.dart';
import '../models/finance_entry.dart';

class ApiService {
  static String baseUrl = 'http://10.0.2.2:8000'; // Default for Android emulator
  static const Duration _timeout = Duration(seconds: 4);

  static Future<void> setBaseUrl(String url) async {
    baseUrl = url;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('base_url', url);
  }

  static Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    baseUrl = prefs.getString('base_url') ?? 'http://10.0.2.2:8000';
  }

  static Future<Map<String, String>> _headers() async {
    final prefs = await SharedPreferences.getInstance();
    final token = prefs.getString('jwt_token');
    return {'Content-Type': 'application/json', if (token != null) 'Authorization': 'Bearer $token'};
  }

  // Auth
  static Future<AppUser> login(String username, String password) async {
    final http.Response response;
    try {
      response = await http
          .post(
            Uri.parse('$baseUrl/auth/login'),
            headers: {'Content-Type': 'application/json'},
            body: jsonEncode({'username': username, 'password': password}),
          )
          .timeout(_timeout);
    } catch (_) {
      throw Exception('ติดต่อเซิร์ฟเวอร์ไม่ได้ ($baseUrl) ตรวจที่อยู่เซิร์ฟเวอร์ในหน้าตั้งค่า');
    }
    if (response.statusCode != 200) {
      throw Exception(
        response.statusCode == 401 ? 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' : 'เข้าสู่ระบบไม่สำเร็จ (HTTP ${response.statusCode})',
      );
    }
    final user = AppUser.fromJson(jsonDecode(response.body));
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('jwt_token', user.token);
    await prefs.setString('username', user.username);
    await prefs.setString('role', user.role);
    return user;
  }

  static Exception _requestError(String action, http.Response response) {
    String? detail;
    try {
      final body = jsonDecode(response.body);
      if (body is Map && body['detail'] != null) {
        detail = body['detail'] is String ? body['detail'] as String : jsonEncode(body['detail']);
      }
    } catch (_) {}
    final message = action + ' failed (HTTP ' + response.statusCode.toString() + ')';
    return Exception(detail == null || detail.isEmpty ? message : message + ': ' + detail);
  }

  /// True when logged in to the real server, not the offline test login.
  static Future<bool> hasServerSession() async {
    final prefs = await SharedPreferences.getInstance();
    final token = prefs.getString('jwt_token');
    return token != null && !token.startsWith('mock_jwt_token_');
  }

  // Push notifications
  static Future<void> registerPushDevice(String token) async {
    final response = await http
        .post(Uri.parse('$baseUrl/push-devices'), headers: await _headers(), body: jsonEncode({'token': token}))
        .timeout(_timeout);
    if (response.statusCode != 204) throw _requestError('Register push device', response);
  }

  static Future<void> removePushDevice(String token) async {
    final response = await http
        .post(Uri.parse('$baseUrl/push-devices/remove'), headers: await _headers(), body: jsonEncode({'token': token}))
        .timeout(_timeout);
    if (response.statusCode != 204) throw _requestError('Remove push device', response);
  }

  // Reference data
  static Future<List<FarmOption>> getTables() async {
    final response = await http.get(Uri.parse('$baseUrl/tables'), headers: await _headers()).timeout(_timeout);
    if (response.statusCode != 200) throw _requestError('Load tables', response);
    final data = jsonDecode(response.body);
    if (data is! List) throw const FormatException('Tables response must be a list');
    return data.map((row) {
      final item = Map<String, dynamic>.from(row as Map);
      final number = (item['table_number'] as num?)?.toInt() ?? 0;
      return FarmOption(id: (item['id'] as num).toInt(), label: 'โต๊ะ ' + number.toString());
    }).toList();
  }

  static Future<List<FarmOption>> getBatches() async {
    final response = await http.get(Uri.parse('$baseUrl/batches'), headers: await _headers()).timeout(_timeout);
    if (response.statusCode != 200) throw _requestError('Load batches', response);
    final data = jsonDecode(response.body);
    if (data is! List) throw const FormatException('Batches response must be a list');
    return data.map((row) {
      final item = Map<String, dynamic>.from(row as Map);
      final number = (item['batch_number'] as num?)?.toInt() ?? 0;
      return FarmOption(id: (item['id'] as num).toInt(), label: 'แบตช์ ' + number.toString());
    }).toList();
  }

  static Future<List<FarmOption>> getCropTypes() async {
    final response = await http.get(Uri.parse('$baseUrl/crop-types'), headers: await _headers()).timeout(_timeout);
    if (response.statusCode != 200) throw _requestError('Load crop types', response);
    final data = jsonDecode(response.body);
    if (data is! List) throw const FormatException('Crop types response must be a list');
    return data.map((row) {
      final item = Map<String, dynamic>.from(row as Map);
      return FarmOption(
        id: (item['id'] as num).toInt(),
        label: (item['name'] ?? '').toString(),
        detail: 'ระยะอนุบาล ' + (item['nursery_days'] ?? '-').toString() + ' วัน',
      );
    }).toList();
  }

  // Crop cycles
  static Future<List<CropCycle>> getCropCycles() async {
    final response = await http.get(Uri.parse('$baseUrl/crop-cycles'), headers: await _headers()).timeout(_timeout);
    if (response.statusCode != 200) throw _requestError('Load crop cycles', response);
    final data = jsonDecode(response.body);
    if (data is! List) throw const FormatException('Crop cycles response must be a list');
    return data.map((row) => CropCycle.fromJson(Map<String, dynamic>.from(row as Map))).toList();
  }

  static Future<CropCycle> createCropCycle(Map<String, dynamic> body) async {
    final response = await http
        .post(Uri.parse('$baseUrl/crop-cycles'), headers: await _headers(), body: jsonEncode(body))
        .timeout(_timeout);
    if (response.statusCode != 201 && response.statusCode != 200) {
      throw _requestError('Create crop cycle', response);
    }
    return CropCycle.fromJson(Map<String, dynamic>.from(jsonDecode(response.body) as Map));
  }

  static Future<CropCycle> updateCropCycle(int id, Map<String, dynamic> body) async {
    final response = await http
        .patch(Uri.parse('$baseUrl/crop-cycles/$id'), headers: await _headers(), body: jsonEncode(body))
        .timeout(_timeout);
    if (response.statusCode != 200) throw _requestError('Update crop cycle', response);
    return CropCycle.fromJson(Map<String, dynamic>.from(jsonDecode(response.body) as Map));
  }

  static Future<void> deleteCropCycle(int id) async {
    final response = await http.delete(Uri.parse('$baseUrl/crop-cycles/$id'), headers: await _headers()).timeout(_timeout);
    if (response.statusCode != 204) throw _requestError('Delete crop cycle', response);
  }

  // Fertiliser and spray use: activities on the server since Phase 3.
  static String _inputKind(String category) {
    const sprayWords = ['ยา', 'สาร', 'ฉีด', 'พ่น'];
    return sprayWords.any(category.contains) ? 'spray' : 'fertilize';
  }

  static Map<String, dynamic> _activityBody(Map<String, dynamic> body, {int? cycleId}) {
    final category = (body['category'] ?? '').toString().trim();
    return {
      if (cycleId != null) 'kind': _inputKind(category),
      if (cycleId != null) 'cycle_ids': [cycleId],
      if (category.isNotEmpty) 'title': category,
      if (body['applied_date'] != null) 'done_on': body['applied_date'],
      if (body.containsKey('note')) 'note': body['note'],
      if (body['items'] != null) 'items': body['items'],
    };
  }

  static Future<List<InputApplication>> getInputApplications(int cycleId) async {
    final uri = Uri.parse('$baseUrl/activities').replace(queryParameters: {'cycle_id': '$cycleId', 'kind': 'fertilize,spray'});
    final response = await http.get(uri, headers: await _headers()).timeout(_timeout);
    if (response.statusCode != 200) throw _requestError('Load input applications', response);
    final data = jsonDecode(response.body);
    if (data is! List) throw const FormatException('Input applications response must be a list');
    final rows = data.map((row) => InputApplication.fromActivity(Map<String, dynamic>.from(row as Map), cycleId)).toList();
    rows.sort((a, b) => b.appliedDate.compareTo(a.appliedDate));
    return rows;
  }

  /// Every activity that covers this cycle, oldest first. Activities on a bare table or other cycles are left out.
  static Future<List<CycleActivity>> getCycleActivities(int cycleId) async {
    final uri = Uri.parse('$baseUrl/activities').replace(queryParameters: {'cycle_id': '$cycleId'});
    final response = await http.get(uri, headers: await _headers()).timeout(_timeout);
    if (response.statusCode != 200) throw _requestError('Load cycle activities', response);
    final data = jsonDecode(response.body);
    if (data is! List) throw const FormatException('Activities response must be a list');
    final rows = data
        .map((row) => Map<String, dynamic>.from(row as Map))
        .where((row) => coversCycle(row, cycleId))
        .map((row) => CycleActivity.fromJson(row, cycleId))
        .toList();
    rows.sort((a, b) {
      final byDate = a.date.compareTo(b.date);
      return byDate != 0 ? byDate : a.id.compareTo(b.id);
    });
    return rows;
  }

  static Future<List<HarvestEntry>> getHarvestEntries(int cycleId) async {
    final response = await http
        .get(Uri.parse('$baseUrl/crop-cycles/$cycleId/harvests'), headers: await _headers())
        .timeout(_timeout);
    if (response.statusCode != 200) throw _requestError('Load harvests', response);
    final data = jsonDecode(response.body);
    if (data is! List) throw const FormatException('Harvests response must be a list');
    return data.map((row) => HarvestEntry.fromJson(Map<String, dynamic>.from(row as Map))).toList();
  }

  static Future<InputApplication> createInputApplication(int cycleId, Map<String, dynamic> body) async {
    final response = await http
        .post(
          Uri.parse('$baseUrl/activities'),
          headers: await _headers(),
          body: jsonEncode({..._activityBody(body, cycleId: cycleId), 'status': 'done'}),
        )
        .timeout(_timeout);
    if (response.statusCode != 201) throw _requestError('Create input application', response);
    return InputApplication.fromActivity(Map<String, dynamic>.from(jsonDecode(response.body) as Map), cycleId);
  }

  static Future<InputApplication> updateInputApplication(int id, Map<String, dynamic> body) async {
    final response = await http
        .patch(Uri.parse('$baseUrl/activities/$id'), headers: await _headers(), body: jsonEncode(_activityBody(body)))
        .timeout(_timeout);
    if (response.statusCode != 200) throw _requestError('Update input application', response);
    final data = Map<String, dynamic>.from(jsonDecode(response.body) as Map);
    return InputApplication.fromActivity(data, InputApplication.firstCycleId(data));
  }

  static Future<void> deleteInputApplication(int id) async {
    final response = await http.delete(Uri.parse('$baseUrl/activities/$id'), headers: await _headers()).timeout(_timeout);
    if (response.statusCode != 204) throw _requestError('Delete input application', response);
  }

  static Future<List<String>> getInputCatalogSuggestions(String query) async {
    final uri = Uri.parse('$baseUrl/input-catalog/suggestions').replace(queryParameters: {'q': query, 'limit': '10'});
    final response = await http.get(uri, headers: await _headers()).timeout(_timeout);
    if (response.statusCode != 200) throw _requestError('Load input catalog', response);
    final data = jsonDecode(response.body);
    if (data is! Map || data['items'] is! List) {
      throw const FormatException('Input catalog response is invalid');
    }
    return (data['items'] as List)
        .map((item) => Map<String, dynamic>.from(item as Map)['item_name'].toString())
        .where((name) => name.isNotEmpty)
        .toList();
  }

  // Tasks
  static Exception _taskRequestError(String action, http.Response response) {
    String? detail;
    try {
      final body = jsonDecode(response.body);
      if (body is Map && body['detail'] != null) {
        detail = body['detail'] is String ? body['detail'] as String : jsonEncode(body['detail']);
      }
    } catch (_) {}
    final message = action + ' failed (HTTP ' + response.statusCode.toString() + ')';
    return Exception(detail == null || detail.isEmpty ? message : message + ': ' + detail);
  }

  static Future<List<TaskItem>> getTasks() async {
    final response = await http.get(Uri.parse('$baseUrl/tasks'), headers: await _headers()).timeout(_timeout);
    if (response.statusCode != 200) throw _taskRequestError('Load activities', response);
    final data = jsonDecode(response.body);
    if (data is! List) throw const FormatException('Activities response must be a list');
    const recordsShownElsewhere = {'nursery', 'fertilize', 'spray'};
    return data
        .map((item) => TaskItem.fromJson(Map<String, dynamic>.from(item as Map)))
        .where((task) => !recordsShownElsewhere.contains(task.kind))
        .toList();
  }

  static Future<TaskItem> createTask(Map<String, dynamic> body) async {
    final response = await http
        .post(Uri.parse('$baseUrl/tasks'), headers: await _headers(), body: jsonEncode(body))
        .timeout(_timeout);
    if (response.statusCode != 200 && response.statusCode != 201) {
      throw _taskRequestError('Create activity', response);
    }
    return TaskItem.fromJson(Map<String, dynamic>.from(jsonDecode(response.body) as Map));
  }

  static Future<TaskItem> updateTask(int id, Map<String, dynamic> body) async {
    final response = await http
        .patch(Uri.parse('$baseUrl/tasks/$id'), headers: await _headers(), body: jsonEncode(body))
        .timeout(_timeout);
    if (response.statusCode != 200) throw _taskRequestError('Update activity', response);
    return TaskItem.fromJson(Map<String, dynamic>.from(jsonDecode(response.body) as Map));
  }

  static Future<void> deleteTask(int id) async {
    final response = await http.delete(Uri.parse('$baseUrl/tasks/$id'), headers: await _headers()).timeout(_timeout);
    if (response.statusCode != 204) throw _taskRequestError('Delete activity', response);
  }

  // Weather
  static Future<List<WeatherInfo>> getWeatherForecast() async {
    final response = await http.get(Uri.parse('$baseUrl/weather/forecast?days=7'), headers: await _headers()).timeout(_timeout);
    if (response.statusCode != 200) {
      throw Exception('โหลดพยากรณ์อากาศไม่สำเร็จ (HTTP ' + response.statusCode.toString() + ')');
    }
    final data = jsonDecode(response.body);
    if (data is! List) throw const FormatException('ข้อมูลพยากรณ์อากาศต้องเป็นรายการ');
    return data.map((item) => WeatherInfo.fromJson(Map<String, dynamic>.from(item as Map))).toList();
  }

  static Future<List<WeatherInfo>> getWeatherHistory() async {
    final response = await http.get(Uri.parse('$baseUrl/weather/history'), headers: await _headers()).timeout(_timeout);
    if (response.statusCode != 200) {
      throw Exception('โหลดประวัติสภาพอากาศไม่สำเร็จ (HTTP ' + response.statusCode.toString() + ')');
    }
    final data = jsonDecode(response.body);
    if (data is! List) throw const FormatException('ข้อมูลประวัติสภาพอากาศต้องเป็นรายการ');
    return data.map((item) => WeatherInfo.fromJson(Map<String, dynamic>.from(item as Map))).toList();
  }

  static Future<Map<String, dynamic>> syncYesterdayWeather() async {
    final response = await http.post(Uri.parse('$baseUrl/weather/sync-yesterday'), headers: await _headers()).timeout(_timeout);
    if (response.statusCode != 200) {
      throw _requestError('ซิงก์ข้อมูลอากาศเมื่อวาน', response);
    }
    final data = jsonDecode(response.body);
    if (data is! Map) {
      throw const FormatException('รูปแบบข้อมูลตอบกลับไม่ถูกต้อง');
    }
    return Map<String, dynamic>.from(data);
  }

  // Farm calendar: everything recorded between two days (YYYY-MM-DD, inclusive).
  static Future<List<TaskItem>> getTasksBetween(String from, String to) async {
    final uri = Uri.parse('$baseUrl/tasks').replace(queryParameters: {'from': from, 'to': to});
    final response = await http.get(uri, headers: await _headers()).timeout(_timeout);
    if (response.statusCode != 200) throw _taskRequestError('Load activities', response);
    final data = jsonDecode(response.body);
    if (data is! List) throw const FormatException('Activities response must be a list');
    return data.map((item) => TaskItem.fromJson(Map<String, dynamic>.from(item as Map))).toList();
  }

  static Future<List<WeatherInfo>> getWeatherHistoryBetween(String from, String to) async {
    final uri = Uri.parse('$baseUrl/weather/history').replace(queryParameters: {'from': from, 'to': to});
    final response = await http.get(uri, headers: await _headers()).timeout(_timeout);
    if (response.statusCode != 200) {
      throw Exception('โหลดประวัติสภาพอากาศไม่สำเร็จ (HTTP ' + response.statusCode.toString() + ')');
    }
    final data = jsonDecode(response.body);
    if (data is! List) throw const FormatException('ข้อมูลประวัติสภาพอากาศต้องเป็นรายการ');
    return data.map((item) => WeatherInfo.fromJson(Map<String, dynamic>.from(item as Map))).toList();
  }

  /// Posted income and expense entries, every page.
  static Future<List<FinanceEntry>> getFinanceEntriesBetween(String from, String to) async {
    const page = 200;
    final entries = <FinanceEntry>[];
    while (true) {
      final uri = Uri.parse('$baseUrl/finance/entries').replace(queryParameters: {
        'from': from,
        'to': to,
        'status': 'posted',
        'limit': '$page',
        'offset': '${entries.length}',
      });
      final response = await http.get(uri, headers: await _headers()).timeout(_timeout);
      if (response.statusCode != 200) throw _requestError('Load finance entries', response);
      final data = Map<String, dynamic>.from(jsonDecode(response.body) as Map);
      final items = (data['items'] as List? ?? const [])
          .map((item) => FinanceEntry.fromJson(Map<String, dynamic>.from(item as Map)))
          .toList();
      entries.addAll(items);
      final total = (data['total'] as num?)?.toInt() ?? entries.length;
      if (items.isEmpty || entries.length >= total) return entries;
    }
  }

  // Customers (Role-aware: Owner full, Developer masked)
  /// Posted income per customer between [from] and [to] (at most 366 days).
  static Future<RevenueSummary> getCustomerRevenue(DateTime from, DateTime to) async {
    String day(DateTime d) => d.toIso8601String().substring(0, 10);
    final uri = Uri.parse('$baseUrl/finance/customers/revenue').replace(queryParameters: {'from': day(from), 'to': day(to)});
    final res = await http.get(uri, headers: await _headers()).timeout(_timeout);
    if (res.statusCode != 200) throw Exception('โหลดรายได้ไม่สำเร็จ (HTTP ${res.statusCode})');
    return RevenueSummary.fromJson(Map<String, dynamic>.from(jsonDecode(res.body) as Map));
  }

  static Future<List<Customer>> getCustomers() async {
    final res = await http.get(Uri.parse('$baseUrl/customers'), headers: await _headers()).timeout(_timeout);
    if (res.statusCode != 200) throw Exception('โหลดรายชื่อลูกค้าไม่สำเร็จ (HTTP ${res.statusCode})');
    final data = jsonDecode(res.body);
    if (data is! List) throw const FormatException('Customers response must be a list');
    return data.map((e) => Customer.fromJson(Map<String, dynamic>.from(e as Map))).toList();
  }

  // Stock items
  static Exception _productError(http.Response response) {
    if (response.statusCode == 409) {
      return Exception(
        response.body.contains('unit cannot be changed')
            ? 'เปลี่ยนหน่วยไม่ได้ เพราะรายการนี้มีประวัติรับเข้า/ใช้ไปแล้ว'
            : 'มีรายการชื่อนี้อยู่แล้ว',
      );
    }
    if (response.statusCode == 422) return Exception('ข้อมูลไม่ถูกต้อง ตรวจจำนวนและหน่วยอีกครั้ง');
    return Exception('ทำรายการไม่สำเร็จ (HTTP ${response.statusCode})');
  }

  static Future<List<Product>> getProducts() async {
    const page = 200; // the API's largest page
    final rows = <Product>[];
    while (true) {
      final uri = Uri.parse('$baseUrl/products').replace(queryParameters: {'limit': '$page', 'offset': '${rows.length}'});
      final res = await http.get(uri, headers: await _headers()).timeout(_timeout);
      if (res.statusCode != 200) throw Exception('โหลดรายการของไม่สำเร็จ (HTTP ${res.statusCode})');
      final data = Map<String, dynamic>.from(jsonDecode(res.body) as Map);
      final items = (data['items'] as List).map((e) => Product.fromJson(Map<String, dynamic>.from(e as Map))).toList();
      rows.addAll(items);
      if (items.isEmpty || rows.length >= (data['total'] as num)) return rows;
    }
  }

  static Future<void> createProduct(Map<String, dynamic> body) async {
    final res = await http
        .post(Uri.parse('$baseUrl/products'), headers: await _headers(), body: jsonEncode(body))
        .timeout(_timeout);
    if (res.statusCode != 201) throw _productError(res);
  }

  static Future<void> updateProduct(int id, Map<String, dynamic> body) async {
    final res = await http
        .patch(Uri.parse('$baseUrl/products/$id'), headers: await _headers(), body: jsonEncode(body))
        .timeout(_timeout);
    if (res.statusCode != 200) throw _productError(res);
  }

  /// Sets the balance to what was counted; the server records the difference as an adjustment.
  static Future<void> adjustProduct(int id, {required double counted, String? note}) async {
    final res = await http
        .post(
          Uri.parse('$baseUrl/products/$id/adjustments'),
          headers: await _headers(),
          body: jsonEncode({'counted_quantity': counted, 'note': ?note}),
        )
        .timeout(_timeout);
    if (res.statusCode != 200) throw _productError(res);
  }

  // Customer orders
  static Exception _orderError(http.Response response) {
    String? detail;
    try {
      final body = jsonDecode(response.body);
      if (body is Map && body['detail'] is String) detail = body['detail'] as String;
    } catch (_) {}
    return Exception(switch (detail) {
      'Order is closed' => 'ออเดอร์นี้ปิดไปแล้ว',
      'Delivery is more than the outstanding quantity' => 'ส่งเกินจำนวนที่ค้างส่ง',
      'Order not found' => 'ไม่พบออเดอร์นี้',
      _ => response.statusCode == 422 ? 'ข้อมูลไม่ถูกต้อง ตรวจรายการอีกครั้ง' : 'ทำรายการไม่สำเร็จ (HTTP ${response.statusCode})',
    });
  }

  /// Newest first. [status] is open / delivered / cancelled / closed, or null for all.
  static Future<List<SalesOrder>> getSalesOrders(String? status) async {
    const page = 50;
    final rows = <SalesOrder>[];
    while (true) {
      final uri = Uri.parse(
        '$baseUrl/sales-orders',
      ).replace(queryParameters: {'limit': '$page', 'offset': '${rows.length}', 'status': ?status});
      final res = await http.get(uri, headers: await _headers()).timeout(_timeout);
      if (res.statusCode != 200) throw Exception('โหลดออเดอร์ไม่สำเร็จ (HTTP ${res.statusCode})');
      final data = Map<String, dynamic>.from(jsonDecode(res.body) as Map);
      final items = (data['items'] as List).map((e) => SalesOrder.fromJson(Map<String, dynamic>.from(e as Map))).toList();
      rows.addAll(items);
      if (items.isEmpty || rows.length >= (data['total'] as num)) return rows;
    }
  }

  static Future<void> createSalesOrder(Map<String, dynamic> body) async {
    final res = await http
        .post(Uri.parse('$baseUrl/sales-orders'), headers: await _headers(), body: jsonEncode(body))
        .timeout(_timeout);
    if (res.statusCode != 201) throw _orderError(res);
  }

  /// Posts one outbound stock document for the lines in [body] (cuts stock, optionally records income).
  static Future<void> deliverSalesOrder(int id, Map<String, dynamic> body) async {
    final res = await http
        .post(Uri.parse('$baseUrl/sales-orders/$id/deliver'), headers: await _headers(), body: jsonEncode(body))
        .timeout(_timeout);
    if (res.statusCode != 201) throw _orderError(res);
  }

  /// [status] is "delivered" (close without cutting stock) or "cancelled". Cannot be undone.
  static Future<void> closeSalesOrder(int id, String status) async {
    final res = await http
        .post(Uri.parse('$baseUrl/sales-orders/$id/close'), headers: await _headers(), body: jsonEncode({'status': status}))
        .timeout(_timeout);
    if (res.statusCode != 200) throw _orderError(res);
  }
}
