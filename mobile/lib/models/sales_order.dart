/// Customer order from GET /sales-orders (web/src/pages/sales/Orders.jsx).
const orderStatusLabels = {
  'open': 'เปิดอยู่',
  'delivered': 'ส่งแล้ว',
  'cancelled': 'ยกเลิก',
  'closed': 'ปิด (ส่งไม่ครบ)',
};

/// How a planting status is drawn: quiet = nothing to do, good = fine, warn = needs attention.
enum PlantingTone { quiet, good, warn, alert }

const _plantingLabels = <String, (String, PlantingTone)>{
  'unmapped': ('ยังไม่ผูกพันธุ์ผัก', PlantingTone.warn),
  'not_required': ('ไม่ต้องปลูก', PlantingTone.quiet),
  'waiting': ('รอเพาะ', PlantingTone.good),
  'late': ('เลยกำหนดเพาะ', PlantingTone.alert),
  'ready': ('รอสร้างรอบปลูก', PlantingTone.warn),
  'planted': ('สร้างรอบปลูกแล้ว', PlantingTone.good),
  'covered': ('ของพอ ไม่ต้องปลูก', PlantingTone.good),
  'manual': ('วางแผนเอง', PlantingTone.quiet),
  'delivered': ('ส่งครบแล้ว', PlantingTone.quiet),
};

class OrderLine {
  const OrderLine({
    required this.id,
    required this.productId,
    required this.productName,
    required this.quantity,
    required this.unit,
    required this.deliveryDate,
    required this.plantingStatus,
    this.cropName,
    this.deliveredQuantity = 0,
    this.unitPrice,
    this.hasPrice = false,
  });

  final int id, productId;
  final String productName, unit, plantingStatus;
  final String? cropName;
  final double quantity, deliveredQuantity;

  /// ISO date, e.g. "2026-12-18".
  final String deliveryDate;

  /// Decimal text from the API. For the developer role it is ciphertext: never show it.
  final String? unitPrice;
  final bool hasPrice;

  factory OrderLine.fromJson(Map<String, dynamic> json) => OrderLine(
    id: (json['id'] as num?)?.toInt() ?? 0,
    productId: (json['product_id'] as num?)?.toInt() ?? 0,
    productName: (json['product_name'] ?? '').toString(),
    cropName: json['crop_name']?.toString(),
    quantity: (json['quantity'] as num?)?.toDouble() ?? 0,
    unit: (json['unit'] ?? '').toString(),
    deliveryDate: (json['delivery_date'] ?? '').toString(),
    plantingStatus: (json['planting_status'] ?? '').toString(),
    deliveredQuantity: (json['delivered_quantity'] as num?)?.toDouble() ?? 0,
    unitPrice: json['unit_price']?.toString(),
    hasPrice: json['has_price'] == true,
  );

  /// Quantity still to deliver, never below zero.
  double get remaining {
    final left = quantity - deliveredQuantity;
    return left > 0 ? left : 0;
  }

  (String, PlantingTone) get planting => _plantingLabels[plantingStatus] ?? (plantingStatus, PlantingTone.quiet);
}

class SalesOrder {
  const SalesOrder({
    required this.id,
    required this.orderNo,
    required this.customerId,
    required this.customerName,
    required this.orderDate,
    required this.status,
    required this.lines,
    this.safetyDays = 0,
    this.deliveryLocation,
    this.note,
    this.isMasked = false,
    this.decryptFailed = false,
  });

  final int id, customerId, safetyDays;
  final String orderNo, customerName, orderDate, status;
  final String? deliveryLocation, note;
  final List<OrderLine> lines;

  /// True for the developer role: customer name and prices are ciphertext.
  final bool isMasked, decryptFailed;

  factory SalesOrder.fromJson(Map<String, dynamic> json) => SalesOrder(
    id: (json['id'] as num?)?.toInt() ?? 0,
    orderNo: (json['order_no'] ?? '').toString(),
    customerId: (json['customer_id'] as num?)?.toInt() ?? 0,
    customerName: (json['customer_name'] ?? '').toString(),
    orderDate: (json['order_date'] ?? '').toString(),
    safetyDays: (json['safety_days'] as num?)?.toInt() ?? 0,
    deliveryLocation: json['delivery_location']?.toString(),
    note: json['note']?.toString(),
    status: (json['status'] ?? '').toString(),
    lines: [for (final l in (json['lines'] as List? ?? const [])) OrderLine.fromJson(Map<String, dynamic>.from(l as Map))],
    isMasked: json['is_masked'] == true,
    decryptFailed: json['decrypt_failed'] == true,
  );

  bool get isOpen => status == 'open';
  bool get nameHidden => isMasked || decryptFailed;
  String get statusLabel => orderStatusLabels[status] ?? status;

  List<OrderLine> get outstanding => [for (final l in lines) if (l.remaining > 0) l];

  /// Earliest delivery date among the lines that still have something to send.
  String? get nextDelivery {
    final dates = [for (final l in outstanding) l.deliveryDate]..sort();
    return dates.isEmpty ? null : dates.first;
  }
}
