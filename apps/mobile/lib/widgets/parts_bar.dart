import 'dart:math';

import 'package:flutter/material.dart';

import '../app/theme.dart';

/// A part of a whole: how much of it there is, and the colour it is drawn in.
typedef BarPart = ({Color color, double amount});

/// Parts of a whole as one bar, in the order they are given. The parts have an order, so where a
/// part lies is the second sign next to its colour. A part with nothing in it is left out, and a bar
/// with nothing at all is an empty track.
class PartsBar extends StatelessWidget {
  const PartsBar(this.parts, {super.key, required this.label, this.height = 12});
  final List<BarPart> parts;

  /// What the bar says, for people who cannot see it.
  final String label;
  final double height;

  @override
  Widget build(BuildContext context) => Semantics(
    container: true,
    image: true,
    label: label,
    child: SizedBox(
      height: height,
      child: CustomPaint(
        painter: _Painter([
          for (final part in parts)
            if (part.amount > 0) part,
        ], empty: context.colors.elevated),
      ),
    ),
  );
}

/// What a colour of the bar stands for, and how much of it there is.
class PartKey extends StatelessWidget {
  const PartKey(this.name, this.amount, {super.key, required this.color});
  final String name;
  final String amount;
  final Color color;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Row(
      mainAxisSize: MainAxisSize.min,
      spacing: 6,
      children: [
        Container(
          width: 10,
          height: 10,
          decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(3)),
        ),
        Flexible(child: Text(name, style: context.tiny)),
        Text(
          amount,
          style: context.tiny.copyWith(fontWeight: FontWeight.w500, color: context.colors.text, fontFeatures: tabular),
        ),
      ],
    ),
  );
}

class _Painter extends CustomPainter {
  const _Painter(this.parts, {required this.empty});

  /// The parts with anything in them, in their order.
  final List<BarPart> parts;

  /// The colour of a bar nothing is in.
  final Color empty;

  /// A part is never narrower than this, so that a few minutes are still seen.
  static const _least = 4.0;

  /// The surface between neighbours.
  static const _between = 2.0;

  /// How wide each part is in [room]: by its amount, but none narrower than the least. What the
  /// short ones take is taken from the others.
  List<double> _widths(double room) {
    final widths = List.filled(parts.length, _least);
    final open = {for (var index = 0; index < parts.length; index++) index};
    var left = room;
    while (open.isNotEmpty) {
      final all = open.fold(0.0, (sum, index) => sum + parts[index].amount);
      final short = {
        for (final index in open)
          if (left * parts[index].amount / all < _least) index,
      };
      if (short.isEmpty) {
        for (final index in open) {
          widths[index] = left * parts[index].amount / all;
        }
        break;
      }
      open.removeAll(short);
      left = max(0, left - _least * short.length);
    }
    return widths;
  }

  @override
  void paint(Canvas canvas, Size size) {
    final corner = Radius.circular(min(4, size.height / 2));
    void piece(double from, double width, Color color) => canvas.drawRRect(RRect.fromLTRBR(from, 0, from + width, size.height, corner), Paint()..color = color);
    if (parts.isEmpty) return piece(0, size.width, empty);
    var from = 0.0;
    for (final (index, width) in _widths(size.width - _between * (parts.length - 1)).indexed) {
      piece(from, width, parts[index].color);
      from += width + _between;
    }
  }

  @override
  bool shouldRepaint(_Painter old) => true;
}
