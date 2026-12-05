class TaskItem {
  final int id;
  final String title;
  final String dueDate;
  final String status;
  final String source;
  final String kind;

  /// Set by the API for the developer role. Manual titles are encrypted, so then `title` is ciphertext.
  final bool isMasked;
  final bool decryptFailed;
  final String? cycleCode;
  final int? tableNumber;
  final String? cropName;

  /// Number for the owner; ciphertext when [isMasked]. Null when not recorded.
  final String? laborCost;
  final String? extraCost;
  final int? workerCount;

  const TaskItem({
    required this.id,
    required this.title,
    required this.dueDate,
    required this.status,
    required this.source,
    this.kind = 'general',
    this.isMasked = false,
    this.decryptFailed = false,
    this.cycleCode,
    this.tableNumber,
    this.cropName,
    this.laborCost,
    this.extraCost,
    this.workerCount,
  });

  bool get isCompleted {
    final normalized = status.toLowerCase();
    return normalized == 'done' || normalized == 'completed';
  }

  TaskItem copyWith({String? status}) => TaskItem(
    id: id,
    title: title,
    dueDate: dueDate,
    status: status ?? this.status,
    source: source,
    kind: kind,
    isMasked: isMasked,
    decryptFailed: decryptFailed,
    cycleCode: cycleCode,
    tableNumber: tableNumber,
    cropName: cropName,
    laborCost: laborCost,
    extraCost: extraCost,
    workerCount: workerCount,
  );

  bool get titleMasked => (isMasked && source == 'manual') || decryptFailed;

  factory TaskItem.fromJson(Map<String, dynamic> json) {
    final id = json['id'];
    if (id is! num) throw const FormatException('Task id is missing or invalid');
    final cycle = json['cycle_info'] is Map ? Map<String, dynamic>.from(json['cycle_info'] as Map) : null;

    return TaskItem(
      id: id.toInt(),
      title: (json['title'] ?? '').toString(),
      dueDate: (json['due_date'] ?? '').toString(),
      status: (json['status'] ?? 'pending').toString(),
      source: (json['source'] ?? 'manual').toString(),
      kind: (json['kind'] ?? 'general').toString(),
      isMasked: json['is_masked'] == true,
      decryptFailed: json['decrypt_failed'] == true,
      cycleCode: cycle?['cycle_code']?.toString(),
      tableNumber: (cycle?['table_number'] as num?)?.toInt(),
      cropName: cycle?['crop_name']?.toString(),
      laborCost: json['labor_cost']?.toString(),
      extraCost: json['extra_cost']?.toString(),
      workerCount: (json['worker_count'] as num?)?.toInt(),
    );
  }
}
