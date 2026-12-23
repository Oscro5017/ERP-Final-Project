import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/crop_cycle.dart';
import '../models/farm_option.dart';
import '../providers/display_provider.dart';
import '../services/api_service.dart';
import '../theme/app_theme.dart';
import '../theme/display_options.dart';
import '../theme/motion.dart';
import '../widgets/app_ui.dart';
import 'crop_cycle_detail_screen.dart';

const _cycleStatuses = ['nursery', 'bushed', 'ready_to_harvest', 'harvesting', 'harvested'];

int _tableNumberOf(FarmOption table) => int.tryParse(table.label.split(' ').last) ?? table.id;

/// Farm tab: grow-table grid + selected-table card + all cycles (docs/ui-mockups/Farm.dc.html).
class CropCyclesScreen extends StatefulWidget {
  const CropCyclesScreen({super.key});

  @override
  State<CropCyclesScreen> createState() => _CropCyclesScreenState();
}

class _CropCyclesScreenState extends State<CropCyclesScreen> {
  bool _isLoading = true;
  List<CropCycle> _cycles = [];
  List<FarmOption> _tables = [];
  List<FarmOption> _batches = [];
  List<FarmOption> _cropTypes = [];
  String? _error;
  String _filterStatus = 'all';
  int? _selectedTableId;

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    if (mounted) setState(() => _isLoading = true);
    try {
      final results = await Future.wait<Object>([
        ApiService.getCropCycles(),
        ApiService.getTables(),
        ApiService.getBatches(),
        ApiService.getCropTypes(),
      ]);
      if (!mounted) return;
      setState(() {
        _cycles = results[0] as List<CropCycle>;
        _tables = [...results[1] as List<FarmOption>]..sort((a, b) => _tableNumberOf(a).compareTo(_tableNumberOf(b)));
        _batches = results[2] as List<FarmOption>;
        _cropTypes = results[3] as List<FarmOption>;
        _error = null;
        _isLoading = false;
        if (_selectedTableId == null || !_tables.any((x) => x.id == _selectedTableId)) {
          _selectedTableId = _firstInterestingTable();
        }
      });
    } catch (error) {
      if (mounted) {
        setState(() {
          _error = error.toString().replaceFirst('Exception: ', '');
          _isLoading = false;
        });
      }
    }
  }

  /// Start on a ready table if there is one, else the first table in use.
  int? _firstInterestingTable() {
    final stages = _stages;
    for (final want in [CycleStage.ready, CycleStage.bushed, CycleStage.nursery]) {
      for (final table in _tables) {
        if (stages[table.id] == want) return table.id;
      }
    }
    return _tables.isEmpty ? null : _tables.first.id;
  }

  Map<int, CycleStage> get _stages => stagesByTable(_cycles.map((c) => (tableId: c.tableId, status: c.status)));

  Future<void> _showAddCycleForm({int? tableId}) async {
    if (_tables.isEmpty || _batches.isEmpty || _cropTypes.isEmpty) {
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('ยังไม่มีข้อมูลโต๊ะ แบตช์ หรือชนิดพืชจากระบบ')));
      return;
    }
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: context.tokens.surface,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
      builder: (_) => _CropCycleFormSheet(
        tables: _tables,
        batches: _batches,
        cropTypes: _cropTypes,
        initialTableId: tableId,
        onSave: (body) async {
          await ApiService.createCropCycle(body);
          await _loadData();
        },
      ),
    );
  }

  Future<void> _openCycle(CropCycle cycle) async {
    await Navigator.push(context, MaterialPageRoute<void>(builder: (_) => CropCycleDetailScreen(cycle: cycle)));
    await _loadData();
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;

    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: RefreshIndicator(
          onRefresh: _loadData,
          color: t.primary,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '${_batches.isEmpty ? '-' : _batches.length} ชุดปลูก · ห่างกันชุดละ 1 สัปดาห์',
                          style: text.bodySmall,
                        ),
                        Text('โต๊ะปลูก ${_tables.isEmpty ? '' : '${_tables.length} โต๊ะ'}', style: text.headlineSmall),
                      ],
                    ),
                  ),
                  // Header button instead of a FAB, which covered the list rows.
                  FilledButton.icon(
                    onPressed: _isLoading ? null : () => _showAddCycleForm(),
                    icon: const Icon(Icons.add, size: 20),
                    label: const Text('รอบใหม่'),
                    style: FilledButton.styleFrom(
                      minimumSize: const Size(44, 44),
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              if (_isLoading && _cycles.isEmpty)
                const Padding(
                  padding: EdgeInsets.all(48),
                  child: Center(child: CircularProgressIndicator()),
                )
              else if (_error != null)
                ErrorCard(message: _error!, onRetry: _loadData)
              else ...[
                _TableGrid(
                  tables: _tables,
                  stages: _stages,
                  selectedId: _selectedTableId,
                  onSelect: (id) => setState(() => _selectedTableId = id),
                ),
                const SizedBox(height: 12),
                if (_selectedTableId != null)
                  SmoothSwitch(
                    child: _SelectedTableCard(
                      key: ValueKey(_selectedTableId),
                      table: _tables.firstWhere((x) => x.id == _selectedTableId),
                      cycles: _cycles.where((c) => c.tableId == _selectedTableId).toList(),
                      onOpen: _openCycle,
                      onStart: () => _showAddCycleForm(tableId: _selectedTableId),
                      onHistory: () => setState(() => _filterStatus = 'table:$_selectedTableId'),
                    ),
                  ),
                const SizedBox(height: 20),
                Text('รอบการผลิตทั้งหมด', style: text.titleLarge?.copyWith(fontSize: 18)),
                const SizedBox(height: 10),
                _filterChips(),
                const SizedBox(height: 10),
                SmoothSwitch(
                  child: KeyedSubtree(key: ValueKey(_filterStatus), child: _cycleList()),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }

  Widget _filterChips() {
    final tableFilter = _filterStatus.startsWith('table:') ? int.tryParse(_filterStatus.substring(6)) : null;
    final chips = <(String, String)>[
      ('ทั้งหมด', 'all'),
      for (final s in _cycleStatuses) (cycleStatusLabel(s), s),
      if (tableFilter != null)
        (
          'โต๊ะ ${_tableNumberOf(_tables.firstWhere(
            (x) => x.id == tableFilter,
            orElse: () => FarmOption(id: tableFilter, label: '$tableFilter'),
          ))}',
          _filterStatus,
        ),
    ];
    return SizedBox(
      height: 44,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        itemCount: chips.length,
        separatorBuilder: (_, _) => const SizedBox(width: 8),
        itemBuilder: (context, i) {
          final (label, value) = chips[i];
          final selected = _filterStatus == value;
          return Semantics(
            selected: selected,
            child: ChoiceChip(
              label: Text(label),
              selected: selected,
              onSelected: (_) => setState(() => _filterStatus = value),
            ),
          );
        },
      ),
    );
  }

  Widget _cycleList() {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final tableFilter = _filterStatus.startsWith('table:') ? int.tryParse(_filterStatus.substring(6)) : null;
    final visible = _cycles.where((c) {
      if (_filterStatus == 'all') return true;
      if (tableFilter != null) return c.tableId == tableFilter;
      return c.status == _filterStatus;
    }).toList()..sort((a, b) => b.nurseryStart.compareTo(a.nurseryStart));

    if (visible.isEmpty) {
      return Container(
        padding: const EdgeInsets.all(20),
        decoration: BoxDecoration(
          borderRadius: AppRadius.card,
          border: Border.all(color: t.muted.withValues(alpha: 0.5)),
        ),
        child: Column(
          children: [
            CircleAvatar(
              radius: 22,
              backgroundColor: t.green1,
              child: Icon(Icons.grass_outlined, color: t.accent),
            ),
            const SizedBox(height: 8),
            Text('ไม่มีรอบการผลิตในกลุ่มนี้', style: text.titleMedium),
          ],
        ),
      );
    }

    return AppCard(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Column(
        children: [
          for (final (i, cycle) in visible.indexed) ...[
            if (i > 0) const Divider(indent: 66),
            InkWell(
              onTap: () => _openCycle(cycle),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                child: Row(
                  children: [
                    Container(
                      width: 38,
                      height: 38,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(color: t.green1, borderRadius: AppRadius.tile),
                      child: Text(
                        '${cycle.tableNumber}',
                        style: TextStyle(
                          fontFamily: AppFonts.display,
                          fontWeight: FontWeight.w700,
                          fontSize: 15,
                          color: t.accent,
                        ),
                      ),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('${cycle.cropTypeName} · ${cycle.cycleCode}', style: text.titleMedium),
                          Text(
                            'แบตช์ ${cycle.batchNumber} · เริ่มเพาะ ${shortThaiDate(cycle.nurseryStart)}',
                            style: text.bodySmall,
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    StatusBadge(status: cycle.status),
                  ],
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _TableGrid extends StatelessWidget {
  const _TableGrid({required this.tables, required this.stages, required this.selectedId, required this.onSelect});

  final List<FarmOption> tables;
  final Map<int, CycleStage> stages;
  final int? selectedId;
  final ValueChanged<int> onSelect;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final display = context.watch<DisplayProvider>().options;
    final simple = display.density == DisplayDensity.simple;
    // Fewer, bigger tiles when the text is bigger or the simple look is chosen (49 small squares is what tires the eyes).
    final columns = simple
        ? (display.size == DisplaySize.xlarge ? 3 : 4)
        : (display.size.scale > 1.3 ? 5 : (display.size.scale > 1.1 ? 6 : 7));
    final counts = {for (final s in CycleStage.values) s: 0};
    for (final table in tables) {
      counts[stages[table.id] ?? CycleStage.empty] = counts[stages[table.id] ?? CycleStage.empty]! + 1;
    }

    Widget grid(List<FarmOption> list) => GridView.count(
      crossAxisCount: columns,
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      mainAxisSpacing: simple ? 8 : 5,
      crossAxisSpacing: simple ? 8 : 5,
      childAspectRatio: simple ? 1 : 0.9,
      children: [
        for (final table in list)
          _TableTile(
            number: _tableNumberOf(table),
            stage: stages[table.id] ?? CycleStage.empty,
            simple: simple,
            selected: table.id == selectedId,
            onTap: () => onSelect(table.id),
          ),
      ],
    );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Wrap(
          spacing: 14,
          runSpacing: 6,
          children: [
            for (final s in CycleStage.values)
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    width: 12,
                    height: 12,
                    decoration: BoxDecoration(
                      color: s == CycleStage.empty ? Colors.transparent : stageColor(t, s),
                      borderRadius: BorderRadius.circular(4),
                      border: s == CycleStage.empty ? Border.all(color: t.muted, width: 1.5) : null,
                    ),
                  ),
                  const SizedBox(width: 6),
                  Text('${stageLabels[s]} ${counts[s]}', style: text.bodySmall?.copyWith(color: t.ink)),
                ],
              ),
          ],
        ),
        const SizedBox(height: 12),
        AppCard(
          padding: const EdgeInsets.all(12),
          child: tables.isEmpty
              ? Padding(
                  padding: const EdgeInsets.all(12),
                  child: Text('ยังไม่มีโต๊ะปลูกในระบบ', style: text.bodySmall),
                )
              : simple
              // Simple look: one section per stage, ready first, so what needs doing is at the top.
              ? Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    for (final stage in const [
                      CycleStage.ready,
                      CycleStage.bushed,
                      CycleStage.nursery,
                      CycleStage.empty,
                    ])
                      if (tables.any((x) => (stages[x.id] ?? CycleStage.empty) == stage)) ...[
                        Padding(
                          padding: const EdgeInsets.only(top: 6, bottom: 8),
                          child: Text(
                            '${stageLabels[stage]}  ${counts[stage]} โต๊ะ',
                            style: text.titleMedium?.copyWith(
                              fontFamily: AppFonts.display,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                        grid([
                          for (final x in tables)
                            if ((stages[x.id] ?? CycleStage.empty) == stage) x,
                        ]),
                        const SizedBox(height: 10),
                      ],
                  ],
                )
              : grid(tables),
        ),
      ],
    );
  }
}

class _TableTile extends StatelessWidget {
  const _TableTile({
    required this.number,
    required this.stage,
    required this.selected,
    required this.onTap,
    this.simple = false,
  });

  final int number;
  final CycleStage stage;
  final bool selected, simple;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final empty = stage == CycleStage.empty;
    // Simple look: like the tag on a nursery tray, a band in the stage colour on plain paper with ink text,
    // so the number and the word always have full contrast. Ready to harvest is the one solid tile.
    final solid = simple && stage == CycleStage.ready;
    final tag = simple && !empty && !solid;
    final ink = !simple
        ? (stage == CycleStage.ready
              ? t.onAccent
              : stage == CycleStage.bushed
              ? t.onGreen2
              : (empty ? t.muted : t.ink))
        : solid
        ? t.onAccent
        : (empty ? t.muted : t.ink);
    final fill = !simple
        ? (empty ? stageColor(t, stage).withValues(alpha: 0) : stageColor(t, stage))
        : solid
        ? stageColor(t, stage)
        : (empty ? t.surface.withValues(alpha: 0) : t.surface);
    final border = selected
        ? Border.all(color: t.ring, width: 3)
        : simple
        ? Border.all(color: solid ? stageColor(t, stage) : (empty ? t.muted : t.border), width: t.borderWidth + 1)
        : Border.all(color: empty ? t.muted.withValues(alpha: 0.35) : stageColor(t, stage), width: empty ? 1.5 : 0);

    return Semantics(
      button: true,
      selected: selected,
      label: 'โต๊ะ $number ${stageLabels[stage]}',
      excludeSemantics: true,
      // Selection ring and stage colour animate; the tile pops slightly when picked.
      child: AnimatedScale(
        scale: selected ? 1.06 : 1,
        duration: Motion.of(context, Motion.quick),
        curve: Motion.ease,
        child: AnimatedContainer(
          duration: Motion.of(context, Motion.quick),
          curve: Motion.ease,
          clipBehavior: Clip.antiAlias,
          decoration: BoxDecoration(color: fill, borderRadius: AppRadius.tile, border: border),
          child: Material(
            type: MaterialType.transparency,
            child: InkWell(
              customBorder: const RoundedRectangleBorder(borderRadius: AppRadius.tile),
              onTap: onTap,
              child: simple
                  ? Column(
                      children: [
                        if (tag) Container(height: 10, color: stageColor(t, stage)),
                        Expanded(
                          child: Center(
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  '$number',
                                  style: TextStyle(
                                    fontFamily: AppFonts.display,
                                    fontSize: 24,
                                    fontWeight: FontWeight.w700,
                                    height: 1.1,
                                    color: ink,
                                  ),
                                ),
                                Text(
                                  stageLabels[stage] ?? '',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: ink),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    )
                  : Center(
                      child: Text(
                        '$number',
                        style: TextStyle(
                          fontFamily: AppFonts.display,
                          fontSize: 14,
                          fontWeight: FontWeight.w600,
                          color: ink,
                        ),
                      ),
                    ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Dark card for the selected table (insight-bg, pill buttons).
class _SelectedTableCard extends StatelessWidget {
  const _SelectedTableCard({
    super.key,
    required this.table,
    required this.cycles,
    required this.onOpen,
    required this.onStart,
    required this.onHistory,
  });

  final FarmOption table;
  final List<CropCycle> cycles;
  final ValueChanged<CropCycle> onOpen;
  final VoidCallback onStart;
  final VoidCallback onHistory;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final active = cycles.where((c) => stageOf(c.status) != CycleStage.empty).toList()
      ..sort((a, b) => stageOf(b.status).index.compareTo(stageOf(a.status).index));
    final crops = active.map((c) => c.cropTypeName).toSet().join(', ');
    final lead = active.isEmpty ? null : active.first;

    final pillStyle = FilledButton.styleFrom(
      backgroundColor: t.pill,
      foregroundColor: t.pillInk,
      minimumSize: const Size(44, 44),
      shape: const StadiumBorder(),
    );
    final ghostStyle = OutlinedButton.styleFrom(
      foregroundColor: t.insightInk,
      backgroundColor: Colors.transparent,
      side: BorderSide(color: t.ghostBorder),
      minimumSize: const Size(44, 44),
      shape: const StadiumBorder(),
    );

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: t.insightBg, borderRadius: AppRadius.card, boxShadow: t.shadow),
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
                    Text(
                      '${table.label} · ${lead == null ? 'ยังไม่ได้ปลูก' : crops}',
                      style: TextStyle(
                        fontFamily: AppFonts.display,
                        fontSize: 20,
                        fontWeight: FontWeight.w700,
                        color: t.insightInk,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      lead == null
                          ? 'ว่าง พร้อมเริ่มรอบใหม่'
                          : 'รอบ ${lead.cycleCode} · แบตช์ ${lead.batchNumber} · เริ่มเพาะ ${shortThaiDate(lead.nurseryStart)}',
                      style: TextStyle(fontSize: 13, color: t.insightMuted),
                    ),
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(color: t.pill, borderRadius: const BorderRadius.all(Radius.circular(12))),
                child: Text(
                  lead == null ? 'ว่าง' : cycleStatusLabel(lead.status),
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: t.pillInk),
                ),
              ),
            ],
          ),
          if (active.length > 1) ...[
            const SizedBox(height: 8),
            Text('ปลูก ${active.length} รอบบนโต๊ะนี้', style: TextStyle(fontSize: 13, color: t.insightMuted)),
          ],
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: FilledButton(
                  style: pillStyle,
                  onPressed: lead == null ? onStart : () => onOpen(lead),
                  child: Text(lead == null ? 'เริ่มรอบใหม่' : 'ดูรอบนี้ / บันทึก'),
                ),
              ),
              if (cycles.isNotEmpty) ...[
                const SizedBox(width: 8),
                OutlinedButton(style: ghostStyle, onPressed: onHistory, child: const Text('ประวัติ')),
              ],
            ],
          ),
        ],
      ),
    );
  }
}

class _CropCycleFormSheet extends StatefulWidget {
  final List<FarmOption> tables;
  final List<FarmOption> batches;
  final List<FarmOption> cropTypes;
  final int? initialTableId;
  final Future<void> Function(Map<String, dynamic> body) onSave;

  const _CropCycleFormSheet({
    required this.tables,
    required this.batches,
    required this.cropTypes,
    required this.onSave,
    this.initialTableId,
  });

  @override
  State<_CropCycleFormSheet> createState() => _CropCycleFormSheetState();
}

class _CropCycleFormSheetState extends State<_CropCycleFormSheet> {
  int? _tableId;
  int? _batchId;
  int? _cropTypeId;
  DateTime _nurseryStart = DateTime.now();
  bool _isSaving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _tableId = widget.initialTableId ?? widget.tables.first.id;
    _batchId = widget.batches.first.id;
    _cropTypeId = widget.cropTypes.first.id;
  }

  Future<void> _chooseDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _nurseryStart,
      firstDate: DateTime(2024),
      lastDate: DateTime(2035),
    );
    if (picked != null && mounted) setState(() => _nurseryStart = picked);
  }

  Future<void> _submit() async {
    if (_tableId == null || _batchId == null || _cropTypeId == null) {
      setState(() => _error = 'กรุณาเลือกโต๊ะ แบตช์ และชนิดพืช');
      return;
    }
    setState(() {
      _isSaving = true;
      _error = null;
    });
    final body = {
      'table_id': _tableId,
      'batch_id': _batchId,
      'crop_type_id': _cropTypeId,
      'nursery_start': _nurseryStart.toIso8601String().substring(0, 10),
      'status': 'nursery',
    };
    try {
      await widget.onSave(body);
      if (mounted) Navigator.of(context).pop();
    } catch (error) {
      if (mounted) {
        setState(() {
          _isSaving = false;
          _error = error.toString().replaceFirst('Exception: ', '');
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final iso = _nurseryStart.toIso8601String().substring(0, 10);
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom, left: 16, right: 16, top: 12),
      child: SafeArea(
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(
                child: Container(
                  width: 40,
                  height: 4,
                  decoration: BoxDecoration(color: t.border, borderRadius: AppRadius.pill),
                ),
              ),
              const SizedBox(height: 12),
              Text('เริ่มรอบปลูกใหม่', style: text.titleLarge),
              const SizedBox(height: 16),
              DropdownButtonFormField<int>(
                initialValue: _tableId,
                decoration: const InputDecoration(labelText: 'โต๊ะปลูก'),
                items: widget.tables.map((item) => DropdownMenuItem(value: item.id, child: Text(item.label))).toList(),
                onChanged: _isSaving ? null : (value) => setState(() => _tableId = value),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _batchId,
                decoration: const InputDecoration(labelText: 'แบตช์'),
                items: widget.batches.map((item) => DropdownMenuItem(value: item.id, child: Text(item.label))).toList(),
                onChanged: _isSaving ? null : (value) => setState(() => _batchId = value),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _cropTypeId,
                decoration: const InputDecoration(labelText: 'ชนิดพืช'),
                items: widget.cropTypes
                    .map((item) => DropdownMenuItem(value: item.id, child: Text(item.label)))
                    .toList(),
                onChanged: _isSaving ? null : (value) => setState(() => _cropTypeId = value),
              ),
              const SizedBox(height: 12),
              OutlinedButton.icon(
                onPressed: _isSaving ? null : _chooseDate,
                icon: const Icon(Icons.calendar_today_outlined),
                label: Text('เริ่มอนุบาล ${shortThaiDate(iso)} ${_nurseryStart.year + 543}'),
              ),
              if (_error != null) ...[
                const SizedBox(height: 8),
                Text(
                  _error!,
                  style: TextStyle(color: t.low, fontWeight: FontWeight.w500),
                ),
              ],
              const SizedBox(height: 20),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: _isSaving ? null : () => Navigator.of(context).pop(),
                      child: const Text('ยกเลิก'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    flex: 2,
                    child: FilledButton(
                      onPressed: _isSaving ? null : _submit,
                      child: _isSaving
                          ? SizedBox(
                              height: 20,
                              width: 20,
                              child: CircularProgressIndicator(strokeWidth: 2, color: t.onPrimary),
                            )
                          : const Text('บันทึก'),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
            ],
          ),
        ),
      ),
    );
  }
}
