// Motion tokens: short, calm movement so changes read as one thing becoming another.
// Every helper honours the phone's "remove animations" setting.
import 'package:flutter/material.dart';

class Motion {
  /// Colour/press feedback: chips, tiles, check buttons.
  static const quick = Duration(milliseconds: 160);

  /// Size/position changes: nav capsule, cards changing content.
  static const medium = Duration(milliseconds: 260);

  /// Content arriving: tab switch, cards fading in, rings filling.
  static const slow = Duration(milliseconds: 420);

  static const ease = Curves.easeOutCubic;
  static const emphasized = Curves.easeInOutCubicEmphasized;

  static bool reduced(BuildContext context) => MediaQuery.maybeDisableAnimationsOf(context) ?? false;

  /// [d], or zero when the user turned animations off.
  static Duration of(BuildContext context, Duration d) => reduced(context) ? Duration.zero : d;
}

/// Fades and lifts its child in once, the first time it is built.
/// Uses transitions driven by one controller, so the child itself is not rebuilt every frame.
class Appear extends StatefulWidget {
  const Appear({super.key, required this.child, this.index = 0});

  final Widget child;

  /// Position in a list: later items start a little later.
  final int index;

  @override
  State<Appear> createState() => _AppearState();
}

class _AppearState extends State<Appear> with SingleTickerProviderStateMixin {
  AnimationController? _controller;
  late Animation<double> _fade;
  late Animation<Offset> _slide;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_controller != null || Motion.reduced(context)) return;
    final delayMs = widget.index.clamp(0, 8) * 45;
    final total = Motion.slow.inMilliseconds + delayMs;
    final c = AnimationController(
      vsync: this,
      duration: Duration(milliseconds: total),
    );
    final curve = CurvedAnimation(
      parent: c,
      curve: Interval(delayMs / total, 1, curve: Motion.ease),
    );
    _fade = curve;
    _slide = Tween(begin: const Offset(0, 0.04), end: Offset.zero).animate(curve);
    _controller = c..forward();
  }

  @override
  void dispose() {
    _controller?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_controller == null) return widget.child;
    return FadeTransition(
      opacity: _fade,
      child: SlideTransition(position: _slide, child: widget.child),
    );
  }
}

/// Cross-fade between states (loading -> content, one item -> another) and ease the height change.
class SmoothSwitch extends StatelessWidget {
  const SmoothSwitch({super.key, required this.child, this.alignment = Alignment.topCenter});

  /// Give the child a Key that changes when the content should switch.
  final Widget child;
  final Alignment alignment;

  @override
  Widget build(BuildContext context) {
    final d = Motion.of(context, Motion.medium);
    return AnimatedSize(
      duration: d,
      curve: Motion.ease,
      alignment: alignment,
      child: AnimatedSwitcher(
        duration: d,
        switchInCurve: Motion.ease,
        switchOutCurve: Curves.easeIn,
        layoutBuilder: (current, previous) => Stack(alignment: alignment, children: [...previous, ?current]),
        child: child,
      ),
    );
  }
}
