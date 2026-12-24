/// Pieces used on several screens, a step above basics.dart.
library;

import 'dart:math';

import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../api/schema.g.dart';
import '../app/links.dart';
import '../app/theme.dart';
import '../domain/content.dart';
import '../i18n/texts.dart';
import 'basics.dart';

const areaOrder = [Area.strength, Area.nutrition, Area.mind, Area.organisation];

IconData areaIcon(Area area) => switch (area) {
  Area.strength => LucideIcons.dumbbell,
  Area.nutrition => LucideIcons.apple,
  Area.mind => LucideIcons.brain,
  Area.organisation => LucideIcons.calendarCheck,
};

String areaName(Area area) => t('areas.${area.wire}');

typedef MenuItem = ({String label, IconData icon, VoidCallback onTap});

/// What is done seldom, behind three dots.
class MoreMenu extends StatelessWidget {
  const MoreMenu(this.items, {super.key, required this.label});
  final List<MenuItem> items;
  final String label;

  @override
  Widget build(BuildContext context) => PopupMenuButton<VoidCallback>(
    tooltip: label,
    icon: Icon(LucideIcons.ellipsisVertical, size: 20, color: context.colors.muted),
    color: Theme.of(context).colorScheme.surfaceContainerHigh,
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(radius),
      side: BorderSide(color: context.colors.border),
    ),
    onSelected: (action) => action(),
    itemBuilder: (context) => [
      for (final item in items)
        PopupMenuItem(
          value: item.onTap,
          child: Row(
            spacing: 12,
            children: [
              Icon(item.icon, size: 18, color: context.colors.muted),
              Flexible(child: Text(item.label, style: context.small)),
            ],
          ),
        ),
    ],
  );
}

/// The round button that marks something as done, and takes that back.
class RoundTick extends StatelessWidget {
  const RoundTick({
    super.key,
    required this.on,
    required this.label,
    required this.onTap,
    this.off = false,
    this.icon,
    this.enabled = true,
    this.counting = false,
  });
  final bool on;

  /// Set aside on purpose: neither done nor waiting.
  final bool off;
  final IconData? icon;
  final String label;
  final bool enabled;

  /// It is being counted, not waiting to be done: while open it is no empty circle to tick, but a
  /// broken one with a gauge in it.
  final bool counting;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final open = counting && !on && !off;
    final button = Material(
      color: on ? c.primary : (off ? c.elevated : Colors.transparent),
      shape: open ? const CircleBorder() : CircleBorder(side: BorderSide(width: 2, color: on ? c.primary : (off ? c.border : c.accented))),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: SizedBox.square(
          dimension: 44,
          child: on || off
              ? Icon(icon ?? LucideIcons.check, size: 20, color: on ? c.onPrimary : c.muted)
              : open
              ? Icon(LucideIcons.gauge, size: 20, color: c.dimmed)
              : null,
        ),
      ),
    );
    return Semantics(
      container: true,
      label: label,
      button: true,
      toggled: on,
      enabled: enabled,
      child: open ? CustomPaint(foregroundPainter: _BrokenCircle(c.accented), child: button) : button,
    );
  }
}

/// The edge of a round button drawn in pieces.
class _BrokenCircle extends CustomPainter {
  const _BrokenCircle(this.color);
  final Color color;

  static const _pieces = 16;

  @override
  void paint(Canvas canvas, Size size) {
    final line = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2;
    final edge = Rect.fromCircle(center: size.center(Offset.zero), radius: size.shortestSide / 2 - 1);
    const step = 2 * pi / _pieces;
    for (var piece = 0; piece < _pieces; piece++) {
      canvas.drawArc(edge, piece * step, step * 0.6, false, line);
    }
  }

  @override
  bool shouldRepaint(_BrokenCircle old) => old.color != color;
}

/// A scale from one to five: five buttons in a row, with a word at each end. A second tap takes the answer back.
class ScaleInput extends StatelessWidget {
  const ScaleInput({super.key, required this.label, required this.low, required this.high, required this.value, required this.onChanged});
  final String label;
  final String low;
  final String high;
  final int? value;
  final ValueChanged<int?> onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Semantics(
      container: true,
      explicitChildNodes: true,
      label: label,
      child: Gaps(6, [
        ExcludeSemantics(
          child: Text(
            label,
            style: context.small.copyWith(fontWeight: FontWeight.w500, color: c.highlighted),
          ),
        ),
        Row(
          spacing: 8,
          children: [
            for (var n = 1; n <= 5; n++)
              Expanded(
                child: Semantics(
                  container: true,
                  label: '$label: $n',
                  selected: value == n,
                  button: true,
                  excludeSemantics: true,
                  onTap: () => onChanged(value == n ? null : n),
                  child: Material(
                    color: value == n ? c.primary : Colors.transparent,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(8),
                      side: BorderSide(color: value == n ? c.primary : c.border),
                    ),
                    clipBehavior: Clip.antiAlias,
                    child: InkWell(
                      onTap: () => onChanged(value == n ? null : n),
                      child: SizedBox(
                        height: 44,
                        child: Center(
                          child: Text(
                            '$n',
                            style: TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: value == n ? c.onPrimary : c.text),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
        Ends(low, high),
      ]),
    );
  }
}

/// A word at each end of a line.
class Ends extends StatelessWidget {
  const Ends(this.low, this.high, {super.key});
  final String low;
  final String high;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisAlignment: MainAxisAlignment.spaceBetween,
    children: [
      Flexible(child: Text(low, style: context.tiny)),
      Flexible(
        child: Text(high, style: context.tiny, textAlign: TextAlign.end),
      ),
    ],
  );
}

/// How strong the research behind something is. A tap says what the letter means.
class EvidenceBadge extends StatelessWidget {
  const EvidenceBadge(this.grade, {super.key});
  final String grade;

  @override
  Widget build(BuildContext context) => Tooltip(
    message: t('evidence.$grade.description'),
    triggerMode: TooltipTriggerMode.tap,
    showDuration: const Duration(seconds: 5),
    margin: const EdgeInsets.symmetric(horizontal: 24),
    child: Pill(t('evidence.$grade.label')),
  );
}

/// Where a claim comes from, to read it there.
class Sources extends StatelessWidget {
  const Sources(this.sources, {super.key});
  final List<Source> sources;

  @override
  Widget build(BuildContext context) => Gaps(6, [
    for (final source in sources)
      Semantics(
        container: true,
        link: true,
        child: InkWell(
          onTap: () => openLink(source.url),
          child: Text(
            source.citation,
            style: context.tiny.copyWith(decoration: TextDecoration.underline, decorationColor: context.colors.dimmed),
          ),
        ),
      ),
  ]);
}

class Bullets extends StatelessWidget {
  const Bullets(this.lines, {super.key, this.style});
  final List<String> lines;
  final TextStyle? style;

  @override
  Widget build(BuildContext context) => Gaps(6, [
    for (final line in lines)
      Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ExcludeSemantics(
            child: SizedBox(width: 16, child: Text('•', style: style ?? context.small)),
          ),
          Expanded(child: Text(line, style: style ?? context.small)),
        ],
      ),
  ]);
}

/// A row that leads somewhere.
class LinkRow extends StatelessWidget {
  const LinkRow({super.key, required this.title, this.subtitle, this.below, this.leading, this.trailing, required this.onTap});
  final String title;
  final String? subtitle;

  /// One more line under the words, which is not words alone.
  final Widget? below;
  final Widget? leading;
  final Widget? trailing;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => InkWell(
    onTap: onTap,
    borderRadius: BorderRadius.circular(8),
    child: ConstrainedBox(
      constraints: const BoxConstraints(minHeight: 44),
      child: Row(
        spacing: 12,
        children: [
          ?leading,
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Text(title, style: context.strong, maxLines: 2, overflow: TextOverflow.ellipsis),
                if (subtitle != null && subtitle!.isNotEmpty) Text(subtitle!, style: context.smallMuted, maxLines: 2, overflow: TextOverflow.ellipsis),
                if (below case final below?) Padding(padding: const EdgeInsets.only(top: 3), child: below),
              ],
            ),
          ),
          trailing ?? Icon(LucideIcons.chevronRight, size: 18, color: context.colors.dimmed),
        ],
      ),
    ),
  );
}

/// One number with a word above it, and below it the word for where it lies on its scale, when it has one.
class Figure extends StatelessWidget {
  const Figure(this.label, this.value, {super.key, this.unit, this.note, this.noteColor});
  final String label;
  final String value;
  final String? unit;

  /// A word under the number, with a dot in the colour that stands for the same.
  final String? note;
  final Color? noteColor;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Column(
      children: [
        Text(label, style: context.smallMuted, textAlign: TextAlign.center),
        Text.rich(
          TextSpan(
            text: value,
            style: context.title.copyWith(fontFeatures: tabular),
            children: [if (unit != null) TextSpan(text: ' $unit', style: context.smallMuted.copyWith(letterSpacing: 0))],
          ),
          textAlign: TextAlign.center,
        ),
        if (note != null)
          Row(
            mainAxisSize: MainAxisSize.min,
            spacing: 6,
            children: [
              if (noteColor != null) Dot(noteColor!, size: 8),
              Flexible(
                child: Text(note!, style: context.small, textAlign: TextAlign.center),
              ),
            ],
          ),
      ],
    ),
  );
}
