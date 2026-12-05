import 'package:flutter/material.dart';

import '../models/task_item.dart';
import '../services/api_service.dart';
import '../theme/app_theme.dart';
import '../theme/motion.dart';
import '../widgets/app_ui.dart';

const _thaiWeekdays = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'];
const _overdueKey = 'overdue';

String _isoDay(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

String _kindLabel(String kind) => switch (kind) {
  'transplant' => 'ย้ายปลูก',
  'harvest' => 'เก็บเกี่ยว',
  'fertilize' => 'ให้ปุ๋ย',
  'spray' => 'พ่นยา',
  'cleanup' => 'ทำความสะอาด',
  'stock_alert' => 'ของใกล้หมด',
  'order_planting' => 'ปลูกตามออร์เดอร์',
  'nursery' => 'เพาะเมล็ด',
  _ => 'งานทั่วไป',
};

/// Activities tab: day strip + timeline (docs/ui-mockups/Activities.dc.html).
class TasksScreen extends StatefulWidget {
  const TasksScreen({super.key});

  @override
  State<TasksScreen> createState() => _TasksScreenState();
}

class _TasksScreenState extends State<TasksScreen> {
  bool _isLoading = true;
  List<TaskItem> _tasks = [];
  String? _loadError;
  late String _selectedDay = _isoDay(DateTime.now());

  @override
  void initState() {
    super.initState();
    _loadTasks();
  }

  Future<void> _loadTasks({bool showLoading = true}) async {
    if (showLoading && mounted) setState(() => _isLoading = true);
    try {
      final tasks = await ApiService.getTasks();
      if (mounted) {
        setState(() {
          _tasks = tasks;
          _loadError = null;
          _isLoading = false;
        });
      }
    } catch (error) {
      if (mounted) {
        setState(() {
          _loadError = error.toString().replaceFirst('Exception: ', '');
          _isLoading = false;
        });
      }
    }
  }

  Future<void> _showTaskForm({TaskItem? task}) async {
    final defaultDate = _selectedDay == _overdueKey ? DateTime.now() : DateTime.tryParse(_selectedDay);
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: context.tokens.surface,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
      builder: (_) => _TaskFormSheet(
        task: task,
        defaultDate: defaultDate,
        onSave: (body) async {
          if (task == null) {
            await ApiService.createTask(body);
          } else {
            await ApiService.updateTask(task.id, body);
          }
          await _loadTasks(showLoading: false);
        },
      ),
    );
  }

  Future<void> _toggleTaskStatus(TaskItem task) async {
    final newStatus = task.isCompleted ? 'pending' : 'done';
    // Flip it on screen right away so the check animates with the tap; undo if the server refuses.
    final before = _tasks;
    setState(() => _tasks = [for (final x in _tasks) x.id == task.id ? x.copyWith(status: newStatus) : x]);
    try {
      await ApiService.updateTask(task.id, {'status': newStatus});
      await _loadTasks(showLoading: false);
    } catch (error) {
      if (mounted) setState(() => _tasks = before);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('เปลี่ยนสถานะไม่สำเร็จ: $error')));
      }
    }
  }

  Future<void> _deleteTask(TaskItem task) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('ลบกิจกรรมนี้?'),
        content: Text(task.titleMasked ? 'ต้องการลบกิจกรรมนี้หรือไม่' : 'ต้องการลบ "${task.title}" หรือไม่'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: const Text('ยกเลิก')),
          FilledButton(onPressed: () => Navigator.pop(dialogContext, true), child: const Text('ลบ')),
        ],
      ),
    );
    if (confirmed != true) return;

    try {
      await ApiService.deleteTask(task.id);
      await _loadTasks(showLoading: false);
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('ลบกิจกรรมไม่สำเร็จ: $error')));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    final todayKey = _isoDay(DateTime.now());
    final overdue = _tasks.where((x) => !x.isCompleted && x.dueDate.compareTo(todayKey) < 0).toList()
      ..sort((a, b) => a.dueDate.compareTo(b.dueDate));
    final pendingCount = _tasks.where((x) => !x.isCompleted).length;
    final days = [for (var i = 0; i < 7; i++) DateTime.now().add(Duration(days: i))];

    final List<TaskItem> visible;
    if (_selectedDay == _overdueKey) {
      visible = overdue;
    } else {
      visible = _tasks.where((x) => x.dueDate.startsWith(_selectedDay)).toList()
        // Open work first, then done.
        ..sort((a, b) => (a.isCompleted ? 1 : 0).compareTo(b.isCompleted ? 1 : 0));
    }

    return SafeArea(
      bottom: false,
      child: RefreshIndicator(
        onRefresh: _loadTasks,
        color: t.primary,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
          children: [
            Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(_isLoading ? ' ' : 'ยังไม่เสร็จ $pendingCount งาน', style: text.bodySmall),
                      Text('กิจกรรม', style: text.headlineSmall),
                    ],
                  ),
                ),
                Tooltip(
                  message: 'เพิ่มงาน',
                  child: Material(
                    color: t.primary,
                    shape: const CircleBorder(),
                    elevation: 0,
                    child: InkWell(
                      customBorder: const CircleBorder(),
                      onTap: () => _showTaskForm(),
                      child: SizedBox.square(dimension: 48, child: Icon(Icons.add, color: t.onPrimary)),
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
            SizedBox(
              height: 70,
              child: ListView(
                scrollDirection: Axis.horizontal,
                clipBehavior: Clip.none,
                children: [
                  if (overdue.isNotEmpty)
                    _DayTile(
                      top: 'ค้าง',
                      middle: '${overdue.length}',
                      bottom: 'งาน',
                      selected: _selectedDay == _overdueKey,
                      warn: true,
                      onTap: () => setState(() => _selectedDay = _overdueKey),
                    ),
                  for (final d in days)
                    _DayTile(
                      top: _isoDay(d) == todayKey ? 'วันนี้' : _thaiWeekdays[d.weekday - 1],
                      middle: '${d.day}',
                      bottom: () {
                        final n = _tasks.where((x) => x.dueDate.startsWith(_isoDay(d))).length;
                        return n == 0 ? '–' : '$n งาน';
                      }(),
                      selected: _selectedDay == _isoDay(d),
                      onTap: () => setState(() => _selectedDay = _isoDay(d)),
                    ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            SmoothSwitch(
              child: KeyedSubtree(
                key: ValueKey('$_selectedDay|$_isLoading|${_loadError != null}|${visible.isEmpty}'),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (_isLoading)
                      const Padding(
                        padding: EdgeInsets.all(48),
                        child: Center(child: CircularProgressIndicator()),
                      )
                    else if (_loadError != null)
                      ErrorCard(message: _loadError!, onRetry: _loadTasks)
                    else if (visible.isEmpty)
                      _EmptyDay(onAdd: () => _showTaskForm())
                    else
                      for (final (i, task) in visible.indexed)
                        Appear(
                          key: ValueKey(task.id),
                          index: i,
                          child: Padding(
                            padding: const EdgeInsets.only(bottom: 12),
                            child: _TimelineItem(
                              task: task,
                              showDate: _selectedDay == _overdueKey,
                              onToggle: () => _toggleTaskStatus(task),
                              onEdit: () => _showTaskForm(task: task),
                              onDelete: () => _deleteTask(task),
                            ),
                          ),
                        ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _DayTile extends StatelessWidget {
  const _DayTile({
    required this.top,
    required this.middle,
    required this.bottom,
    required this.selected,
    required this.onTap,
    this.warn = false,
  });

  final String top, middle, bottom;
  final bool selected, warn;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final bg = selected ? t.primary : (warn ? t.warnBg : t.surface);
    final ink = selected ? t.onPrimary : (warn ? t.warnInk : t.ink);
    final sub = selected ? t.onPrimary : (warn ? t.warnInk : t.muted);
    return Padding(
      padding: const EdgeInsets.only(right: 8),
      child: Semantics(
        button: true,
        selected: selected,
        label: '$top $middle $bottom',
        excludeSemantics: true,
        child: AnimatedContainer(
          duration: Motion.of(context, Motion.quick),
          curve: Motion.ease,
          decoration: BoxDecoration(
            color: bg,
            borderRadius: const BorderRadius.all(Radius.circular(18)),
            border: Border.all(color: selected || warn ? bg : t.border),
            boxShadow: selected ? t.shadowSm : null,
          ),
          child: Material(
            type: MaterialType.transparency,
            child: InkWell(
              customBorder: const RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(18))),
              onTap: onTap,
              child: SizedBox(
                width: 62,
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(top, style: TextStyle(fontSize: 12, color: sub)),
                    Text(
                      middle,
                      style: TextStyle(
                        fontFamily: AppFonts.display,
                        fontSize: 18,
                        fontWeight: selected ? FontWeight.w700 : FontWeight.w600,
                        color: ink,
                      ),
                    ),
                    Text(bottom, style: TextStyle(fontSize: 12, color: sub)),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _TimelineItem extends StatelessWidget {
  const _TimelineItem({
    required this.task,
    required this.showDate,
    required this.onToggle,
    required this.onEdit,
    required this.onDelete,
  });

  final TaskItem task;
  final bool showDate;
  final VoidCallback onToggle, onEdit, onDelete;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final done = task.isCompleted;
    final isInput = task.kind == 'fertilize' || task.kind == 'spray';
    final isAlert = task.kind == 'stock_alert';
    final (tag, tagBg, tagInk) = done
        ? ('เสร็จแล้ว', t.green1, t.accent)
        : isAlert
        ? (_kindLabel(task.kind), t.warnBg, t.warnInk)
        : isInput
        ? (_kindLabel(task.kind), t.sand, t.sandInk)
        : (_kindLabel(task.kind), t.green1, t.accent);
    final dot = done ? t.green2 : (isAlert ? t.dot : t.accent);

    final where = [
      if (task.tableNumber != null) 'โต๊ะ ${task.tableNumber}',
      if (task.cycleCode != null) 'รอบ ${task.cycleCode}',
      if (task.cropName != null && task.cropName!.isNotEmpty) task.cropName!,
      if (showDate) 'กำหนด ${shortThaiDate(task.dueDate)}',
    ].join(' · ');

    final hasMoney = task.laborCost != null || task.extraCost != null;

    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SizedBox(
          width: 20,
          child: Padding(
            padding: const EdgeInsets.only(top: 22),
            child: Center(
              child: Container(
                width: 10,
                height: 10,
                decoration: BoxDecoration(color: dot, shape: BoxShape.circle),
              ),
            ),
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: Container(
            decoration: BoxDecoration(
              color: done ? t.track : t.surface,
              borderRadius: const BorderRadius.all(Radius.circular(22)),
              border: done ? null : Border.all(color: t.border),
              boxShadow: done ? null : t.shadow,
            ),
            padding: const EdgeInsets.fromLTRB(16, 12, 6, 12),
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
                          if (task.titleMasked)
                            MaskedText(task.title)
                          else
                            Text(
                              task.title,
                              style: TextStyle(
                                fontSize: 15,
                                fontWeight: FontWeight.w600,
                                color: done ? t.muted : t.ink,
                                decoration: done ? TextDecoration.lineThrough : null,
                              ),
                            ),
                          if (where.isNotEmpty) ...[
                            const SizedBox(height: 2),
                            Text(where, style: TextStyle(fontSize: 13, color: t.muted)),
                          ],
                          const SizedBox(height: 8),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                            decoration: BoxDecoration(color: tagBg, borderRadius: const BorderRadius.all(Radius.circular(10))),
                            child: Text(
                              tag,
                              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: tagInk),
                            ),
                          ),
                        ],
                      ),
                    ),
                    _DoneButton(done: done, onTap: onToggle),
                    PopupMenuButton<String>(
                      tooltip: 'จัดการกิจกรรม',
                      icon: Icon(Icons.more_vert, color: t.muted),
                      onSelected: (action) => action == 'edit' ? onEdit() : onDelete(),
                      itemBuilder: (context) => [
                        if (!task.titleMasked) const PopupMenuItem(value: 'edit', child: Text('แก้ไข')),
                        const PopupMenuItem(value: 'delete', child: Text('ลบ')),
                      ],
                    ),
                  ],
                ),
                if (hasMoney) ...[
                  const SizedBox(height: 10),
                  Container(height: 1, color: t.border),
                  const SizedBox(height: 8),
                  Padding(
                    padding: const EdgeInsets.only(right: 10),
                    child: Row(
                      children: [
                        Text(
                          task.workerCount == null ? 'ค่าใช้จ่าย' : 'ค่าแรง · ${task.workerCount} คน',
                          style: TextStyle(fontSize: 13, color: t.muted),
                        ),
                        const Spacer(),
                        task.isMasked
                            ? MaskedAmount(
                                style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: t.ink),
                              )
                            : Text(
                                '฿${_money(task.laborCost)}${task.extraCost == null ? '' : ' + ${_money(task.extraCost)}'}',
                                style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: t.ink),
                              ),
                      ],
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ],
    );
  }

  static String _money(String? raw) {
    final v = double.tryParse(raw ?? '');
    if (v == null) return '0';
    return v == v.roundToDouble() ? v.round().toString() : v.toStringAsFixed(2);
  }
}

/// 48px round check button: mark done / not done.
class _DoneButton extends StatelessWidget {
  const _DoneButton({required this.done, required this.onTap});

  final bool done;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return Semantics(
      button: true,
      checked: done,
      label: done ? 'ทำเครื่องหมายว่ายังไม่เสร็จ' : 'ทำเครื่องหมายว่าเสร็จแล้ว',
      excludeSemantics: true,
      child: InkResponse(
        onTap: onTap,
        radius: 24,
        child: SizedBox.square(
          dimension: 48,
          child: Center(
            child: AnimatedContainer(
              duration: Motion.of(context, Motion.quick),
              curve: Motion.ease,
              width: 28,
              height: 28,
              decoration: BoxDecoration(
                color: done ? t.accent : t.accent.withValues(alpha: 0),
                shape: BoxShape.circle,
                border: Border.all(color: done ? t.accent : t.green2, width: 2),
              ),
              child: AnimatedScale(
                scale: done ? 1 : 0,
                duration: Motion.of(context, Motion.medium),
                curve: Curves.easeOutBack,
                child: Icon(Icons.check, size: 16, color: t.onAccent),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _EmptyDay extends StatelessWidget {
  const _EmptyDay({required this.onAdd});

  final VoidCallback onAdd;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
    return Container(
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 32),
      decoration: BoxDecoration(
        color: t.surface,
        borderRadius: AppRadius.card,
        border: Border.all(color: t.border),
        boxShadow: t.shadow,
      ),
      child: Column(
        children: [
          CircleAvatar(
            radius: 28,
            backgroundColor: t.green1,
            child: Icon(Icons.event_available_outlined, color: t.accent),
          ),
          const SizedBox(height: 10),
          Text('ไม่มีงานในวันนี้', style: text.titleLarge?.copyWith(fontSize: 17)),
          const SizedBox(height: 4),
          Text('งานจากรอบการผลิตจะขึ้นเองตามแผน หรือเพิ่มงานเองได้', style: text.bodySmall, textAlign: TextAlign.center),
          const SizedBox(height: 14),
          FilledButton(onPressed: onAdd, child: const Text('เพิ่มงาน')),
        ],
      ),
    );
  }
}

class _TaskFormSheet extends StatefulWidget {
  final TaskItem? task;
  final DateTime? defaultDate;
  final Future<void> Function(Map<String, dynamic> body) onSave;

  const _TaskFormSheet({required this.task, required this.onSave, this.defaultDate});

  @override
  State<_TaskFormSheet> createState() => _TaskFormSheetState();
}

class _TaskFormSheetState extends State<_TaskFormSheet> {
  late final TextEditingController _titleController;
  late DateTime _selectedDate;
  bool _isSaving = false;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _titleController = TextEditingController(text: widget.task?.title ?? '');
    _selectedDate = DateTime.tryParse(widget.task?.dueDate ?? '') ?? widget.defaultDate ?? DateTime.now();
  }

  @override
  void dispose() {
    _titleController.dispose();
    super.dispose();
  }

  Future<void> _selectDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _selectedDate,
      firstDate: DateTime(2024),
      lastDate: DateTime(2035),
    );
    if (picked != null && mounted) setState(() => _selectedDate = picked);
  }

  Future<void> _submit() async {
    final title = _titleController.text.trim();
    if (title.isEmpty) {
      setState(() => _errorMessage = 'กรุณาระบุชื่องาน');
      return;
    }

    setState(() {
      _isSaving = true;
      _errorMessage = null;
    });
    final body = {'title': title, 'due_date': _isoDay(_selectedDate)};

    try {
      await widget.onSave(body);
      if (mounted) Navigator.of(context).pop();
    } catch (error) {
      if (mounted) {
        setState(() {
          _isSaving = false;
          _errorMessage = error.toString().replaceFirst('Exception: ', '');
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final text = Theme.of(context).textTheme;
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
              Text(widget.task == null ? 'เพิ่มงาน' : 'แก้ไขงาน', style: text.titleLarge),
              const SizedBox(height: 16),
              TextField(
                controller: _titleController,
                autofocus: true,
                maxLength: 200,
                enabled: !_isSaving,
                decoration: const InputDecoration(labelText: 'ชื่องาน'),
              ),
              const SizedBox(height: 4),
              OutlinedButton.icon(
                onPressed: _isSaving ? null : _selectDate,
                icon: const Icon(Icons.calendar_today_outlined),
                label: Text('วันที่ ${shortThaiDate(_isoDay(_selectedDate))} ${_selectedDate.year + 543}'),
              ),
              if (_errorMessage != null) ...[
                const SizedBox(height: 8),
                Text(
                  _errorMessage!,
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
                          ? SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2, color: t.onPrimary))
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
