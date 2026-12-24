import 'dart:math';

import 'package:flutter/material.dart';

import '../../app/theme.dart';
import '../../domain/time_view.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';

/// What the time went on, as bars from the most to the least: apps, projects, languages. One colour,
/// because the bars compare amounts of the same thing; the names and the times stay in the text
/// colours. The few most used are shown, and the rest when asked for.
class TimeBars extends StatefulWidget {
  const TimeBars(this.items, {super.key, required this.color, this.first = 5});
  final List<({String name, int seconds})> items;
  final Color color;

  /// How many are shown before the rest is asked for.
  final int first;

  @override
  State<TimeBars> createState() => _TimeBarsState();
}

class _TimeBarsState extends State<TimeBars> {
  bool _all = false;

  @override
  Widget build(BuildContext context) {
    final bars = rankedBars(widget.items);
    final shown = _all ? bars : bars.take(widget.first).toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final (index, bar) in shown.indexed)
          Padding(
            padding: EdgeInsets.only(top: index == 0 ? 0 : 8),
            // Read as one thing: the name, and how long.
            child: MergeSemantics(
              child: Row(
                spacing: 12,
                children: [
                  // The same columns in every row, so that the bars start and end on the same lines.
                  Expanded(
                    flex: 5,
                    child: Text(bar.name, style: context.small, maxLines: 1, overflow: TextOverflow.ellipsis),
                  ),
                  Expanded(
                    flex: 5,
                    child: Align(
                      alignment: Alignment.centerLeft,
                      child: FractionallySizedBox(
                        widthFactor: max(0.02, bar.share),
                        child: Container(
                          height: 8,
                          decoration: BoxDecoration(color: widget.color, borderRadius: BorderRadius.circular(4)),
                        ),
                      ),
                    ),
                  ),
                  Expanded(
                    flex: 4,
                    child: Text(
                      bar.text,
                      style: context.smallMuted.copyWith(fontFeatures: tabular),
                      textAlign: TextAlign.end,
                      maxLines: 1,
                    ),
                  ),
                ],
              ),
            ),
          ),
        if (bars.length > widget.first)
          Btn(
            _all ? t('common.showLess') : t('common.showAll', {'n': bars.length}),
            look: Look.link,
            tone: Tone.neutral,
            small: true,
            onPressed: () => setState(() => _all = !_all),
          ),
      ],
    );
  }
}
