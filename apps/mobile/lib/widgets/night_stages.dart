import 'dart:math';

import 'package:flutter/material.dart';

import '../app/theme.dart';
import '../domain/basics.dart';
import '../domain/night_charts.dart';
import '../domain/night_detail.dart';
import '../domain/words.dart';
import '../i18n/texts.dart';
import 'chart_parts.dart';

/// A share is written on a part that is at least this wide. On a narrower one it stays in the list below.
const _room = 44.0;

const _nearlyBlack = Color(0xFF09090B);
const _white = Color(0xFFFFFFFF);

/// The stages of one night as parts of one bar, from awake to deep, and under it the minutes and the
/// share of each next to what is usual for the person. No stage has a goal: nothing here says that
/// one of them is too short or too long.
class NightStages extends StatelessWidget {
  const NightStages(this.parts, {super.key});

  /// In the order of the stages. `usual` is the usual range of its minutes in words, when there is one.
  final List<({Stage stage, double minutes, String? usual})> parts;

  /// What is written on each step of the hue: white or nearly black, whichever is easier to read on it in the light and in the dark.
  static Color _ink(Stage stage, Brightness brightness) => switch ((stage, brightness)) {
    (Stage.rem, _) => _nearlyBlack,
    (Stage.awake, Brightness.light) => _nearlyBlack,
    (Stage.awake, Brightness.dark) => _white,
    (_, Brightness.light) => _white,
    (_, Brightness.dark) => _nearlyBlack,
  };

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final whole = parts.fold(0.0, (sum, part) => sum + part.minutes);
    final shown = [
      for (final part in parts)
        (
          stage: part.stage,
          minutes: part.minutes,
          usual: part.usual,
          name: t('nights.stages.${part.stage.name}'),
          length: formatMinutes(jsRound(part.minutes).toInt()),
          share: whole > 0 ? part.minutes / whole : 0.0,
          color: c.stages[stageKeys.indexOf(part.stage)],
        ),
    ];
    String percent(double share) => '${jsRound(share * 100).toInt()}%';
    final scaler = MediaQuery.textScalerOf(context).clamp(maxScaleFactor: chartTextScale);
    // With large letters a name, its minutes and its share do not fit side by side: then the numbers go under the name.
    final large = MediaQuery.textScalerOf(context).scale(10) > 10 * chartTextScale;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(
          container: true,
          image: true,
          label: [for (final part in shown) '${part.name} ${part.length}'].join(', '),
          child: ExcludeSemantics(
            child: LayoutBuilder(
              builder: (context, box) => SizedBox(
                height: 28,
                child: Row(
                  spacing: 2,
                  children: [
                    for (final part in shown)
                      if (part.minutes > 0)
                        Expanded(
                          flex: max(1, (part.minutes * 10).round()),
                          child: Container(
                            alignment: Alignment.centerLeft,
                            padding: const EdgeInsets.only(left: 6),
                            decoration: BoxDecoration(color: part.color, borderRadius: BorderRadius.circular(2)),
                            child: part.share * box.maxWidth >= _room
                                ? Text(
                                    percent(part.share),
                                    maxLines: 1,
                                    softWrap: false,
                                    overflow: TextOverflow.clip,
                                    textScaler: scaler,
                                    style: TextStyle(
                                      fontSize: 12,
                                      height: 1,
                                      fontWeight: FontWeight.w500,
                                      fontFeatures: tabular,
                                      color: _ink(part.stage, Theme.of(context).brightness),
                                    ),
                                  )
                                : null,
                          ),
                        ),
                  ],
                ),
              ),
            ),
          ),
        ),
        const SizedBox(height: 12),
        for (final (index, part) in shown.indexed)
          Padding(
            padding: EdgeInsets.only(top: index == 0 ? 0 : 10),
            child: MergeSemantics(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: Container(
                          width: 10,
                          height: 10,
                          decoration: BoxDecoration(color: part.color, borderRadius: BorderRadius.circular(2)),
                        ),
                      ),
                      Expanded(child: Text(part.name, style: context.small)),
                      if (!large) ...[
                        Text(
                          part.length,
                          style: context.strong.copyWith(fontWeight: FontWeight.w500, fontFeatures: tabular),
                        ),
                        SizedBox(
                          width: 48,
                          child: Text(
                            percent(part.share),
                            textAlign: TextAlign.end,
                            style: context.smallMuted.copyWith(fontFeatures: tabular),
                          ),
                        ),
                      ],
                    ],
                  ),
                  if (large)
                    Padding(
                      padding: const EdgeInsets.only(left: 18),
                      child: Wrap(
                        spacing: 8,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Text(
                            part.length,
                            style: context.strong.copyWith(fontWeight: FontWeight.w500, fontFeatures: tabular),
                          ),
                          Text(percent(part.share), style: context.smallMuted.copyWith(fontFeatures: tabular)),
                        ],
                      ),
                    ),
                  if (part.usual case final usual?)
                    Padding(
                      padding: const EdgeInsets.only(left: 18),
                      child: Text(t('nights.usual', {'range': usual}), style: context.smallMuted.copyWith(fontFeatures: tabular)),
                    ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}
