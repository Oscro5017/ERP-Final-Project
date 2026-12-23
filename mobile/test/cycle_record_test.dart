import 'package:erp_oganic_farm/models/cycle_record.dart';
import 'package:erp_oganic_farm/models/input_application.dart';
import 'package:flutter_test/flutter_test.dart';

// Made-up data: one cycle, a second one of the same crop, and a fertilizer they shared.
const hero = 1;
const twin = 2;

Map<String, dynamic> activity(int id, String kind, List<Map<String, dynamic>> targets, List<List<Object>> items) => {
  'id': id,
  'kind': kind,
  'status': 'done',
  'done_on': '2026-11-${10 + id}',
  'targets': targets,
  'items': [for (final item in items) {'item_name': item[0], 'quantity': item[1], 'unit': item[2]}],
};

List<Map<String, dynamic>> only(int cycle) => [
  {'crop_cycle_id': cycle, 'share': 1.0},
];

final shared = [
  {'crop_cycle_id': hero, 'share': 0.5},
  {'crop_cycle_id': twin, 'share': 0.5},
];

final rows = [
  activity(1, 'fertilize', only(hero), [['ปุ๋ย A', 2, 'ลิตร']]),
  activity(2, 'fertilize', shared, [['ปุ๋ย A', 4, 'ลิตร'], ['ปุ๋ย B', 2, 'ลิตร']]),
  activity(3, 'spray', only(hero), [['สารสะเดา', 50, 'มล.']]),
  activity(4, 'fertilize', only(twin), [['ปุ๋ย A', 3, 'ลิตร']]),
  activity(5, 'fertilize', only(hero), [['ปุ๋ย A', 2, 'ลิตร'], ['ปุ๋ย B', 1, 'ลิตร']]),
  activity(6, 'general', [{'crop_cycle_id': null, 'table_id': 4, 'share': null}], []),
];

void main() {
  test('keeps only the activities that cover the cycle', () {
    expect(rows.where((row) => coversCycle(row, hero)).map((row) => row['id']), [1, 2, 3, 5]);
    expect(rows.where((row) => coversCycle(row, twin)).map((row) => row['id']), [2, 4]);
  });

  test('sums the hero cycle materials to the answer key', () {
    final activities = rows.where((row) => coversCycle(row, hero)).map((row) => CycleActivity.fromJson(row, hero)).toList();
    final (totals, masked) = materialsFor(activities);
    expect(masked, isFalse);
    expect(totals.map((row) => '${row.name} ${formatAmount(row.quantity)} ${row.unit}'), [
      'ปุ๋ย A 6 ลิตร',
      'ปุ๋ย B 2 ลิตร',
      'สารสะเดา 50 มล.',
    ]);
  });

  test('a shared fertilizer shows this cycle part and the whole amount', () {
    final application = InputApplication.fromActivity(rows[1], hero);
    expect(application.items.first.quantity, '2');
    expect(application.items.first.sharedTotal, '4');
    final alone = InputApplication.fromActivity(rows[0], hero);
    expect(alone.items.first.sharedTotal, isNull);
  });

  test('adds up harvest entries and skips voided ones', () {
    final (entries, total) = harvestSummary([
      HarvestEntry.fromJson({'id': 2, 'harvested_on': '2026-12-06', 'quantity_kg': 3}),
      HarvestEntry.fromJson({'id': 1, 'harvested_on': '2026-12-05', 'quantity_kg': 5}),
      HarvestEntry.fromJson({'id': 3, 'harvested_on': '2026-12-06', 'quantity_kg': 9, 'voided_at': '2026-12-06T10:00:00'}),
    ]);
    expect(entries.map((entry) => entry.id), [1, 2]);
    expect(total, 8);
  });
}
