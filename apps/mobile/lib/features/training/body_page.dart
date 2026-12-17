import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/personal_store.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/body.dart';
import '../../domain/dates.dart';
import '../../domain/words.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/line_chart.dart';
import '../../widgets/overlays.dart';
import '../today/sync_notice.dart';

final bodyProvider = personalStore(BodyStore.new);

/// Body weight and circumferences. A value is shown at once and sent when there is a connection,
/// like a habit: the scale is in the bathroom, the connection may not be.
class BodyStore extends PersonalStore {
  BodyStore(super.ref);

  MeasurementMetric metric = MeasurementMetric.weight;

  /// Oldest first.
  List<Measurement> items = const [];
  bool loaded = false;
  String? errorKey;

  String _key(MeasurementMetric metric) => 'body:${metric.wire}';
  Future<void> _keep() => keep(_key(metric), MeasurementList(items: items).toJson());

  void choose(MeasurementMetric next) {
    if (next == metric) return;
    metric = next;
    items = const [];
    loaded = false;
    changed();
    unawaited(load());
  }

  Future<void> load() async {
    final asked = metric;
    errorKey = null;
    try {
      await sendFirst();
      final counted = changes;
      final to = currentDate;
      final fresh = await api.listMeasurements(metric: asked, from: addDays(to, -365), to: to);
      // Another kind was chosen, or a value added, while the answer was on its way.
      if (asked != metric) return;
      if (!outdated(counted)) {
        items = fresh.items;
        await _keep();
      }
    } on Object catch (error) {
      final stored = await kept(_key(asked), MeasurementList.fromJson);
      if (asked != metric) return;
      if (stored != null) {
        items = stored.items;
      } else if (items.isEmpty) {
        errorKey = problemMessageKey(error);
      }
    }
    loaded = true;
    changed();
  }

  /// Resolves to whether the value is safe, on the server or on this phone.
  Future<bool> save(LocalDate date, double value) async {
    final saved = Measurement(metric: metric, date: date, value: value, updatedAt: DateTime.now().toUtc().toIso8601String());
    items = [...items.where((item) => item.date != date), saved]..sort((a, b) => a.date.compareTo(b.date));
    changed();
    final sent = queue('PUT', ApiPath.putMeasurement(metric: metric, date: date), 'measurement:${metric.wire}:$date', MeasurementInput(value: value).toJson());
    await _keep();
    return await sent != null;
  }

  Future<void> remove(Measurement item) async {
    items = [...items.where((other) => other.date != item.date)];
    changed();
    final sent = queue('DELETE', ApiPath.deleteMeasurement(metric: item.metric, date: item.date), 'measurement:${item.metric.wire}:${item.date}');
    await _keep();
    await sent;
  }
}

class BodyPage extends ConsumerStatefulWidget {
  const BodyPage({super.key});

  @override
  ConsumerState<BodyPage> createState() => _BodyPageState();
}

class _BodyPageState extends ConsumerState<BodyPage> with Reloading {
  late LocalDate _date = ref.read(bodyProvider).currentDate;
  double? _value;
  bool _saving = false;

  @override
  Future<void> load() => ref.read(bodyProvider).load();

  Future<void> _save() async {
    await leaveField();
    final value = _value;
    if (value == null) return toast(t('body.invalid'), icon: LucideIcons.pencil);
    setState(() => _saving = true);
    final safe = await ref.read(bodyProvider).save(_date, value);
    if (safe) toast(t('body.saved'), icon: LucideIcons.check);
    if (mounted) {
      setState(() {
        _saving = false;
        if (safe) _value = null;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(bodyProvider);
    final (metric, items) = (store.metric, store.items);
    final weight = metric == MeasurementMetric.weight;
    final unit = weight ? 'kg' : 'cm';
    final valueLabel = t('body.value', {'unit': unit});
    final (least, most) = weight ? (20.0, 400.0) : (10.0, 300.0);
    return PageBody(
      title: t('body.title'),
      description: t('body.lead'),
      onRefresh: load,
      children: [
        const SyncNotice(),
        AppCard(
          child: Gaps(16, [
            Field(
              t('body.metric'),
              child: Choice<MeasurementMetric>(
                value: metric,
                options: {for (final value in MeasurementMetric.values) value: t('body.metrics.${value.wire}')},
                onChanged: (next) {
                  setState(() => _value = null);
                  store.choose(next);
                },
              ),
            ),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: 12,
              children: [
                Expanded(
                  flex: 3,
                  child: Field(
                    t('body.date'),
                    child: DateBox(value: _date, last: store.currentDate, label: t('body.date'), onChanged: (date) => setState(() => _date = date ?? _date)),
                  ),
                ),
                Expanded(
                  flex: 2,
                  child: Field(
                    valueLabel,
                    child: NumberBox(value: _value, live: false, min: least, max: most, label: valueLabel, onChanged: (value) => _value = value),
                  ),
                ),
              ],
            ),
            Btn(t('common.save'), onPressed: _save, loading: _saving, block: true),
          ]),
        ),
        if (!store.loaded || (store.errorKey != null && items.isEmpty))
          Waiting(errorKey: store.errorKey, onRetry: load)
        else if (items.isEmpty)
          AppCard(child: Text(t('body.empty'), style: context.smallMuted))
        else ...[
          if (weight || items.length >= 2) AppCard(child: weight ? _trend(store) : _chart([_line(store)], metric, unit)),
          AppCard(
            child: Gaps(8, [
              Heading(t('body.entries')),
              Rows([
                for (final item in items.reversed)
                  Row(
                    key: ValueKey(item.date),
                    spacing: 8,
                    children: [
                      Expanded(child: Text(capitalised(weekdayDayMonthYear(item.date)), style: context.smallMuted)),
                      Text('${formatDecimal(item.value, 1)} $unit', style: context.strong.copyWith(fontFeatures: tabular)),
                      IconBtn(LucideIcons.x, size: 18, label: t('body.remove', {'date': weekdayDayMonthYear(item.date)}), onPressed: () => store.remove(item)),
                    ],
                  ),
              ], gap: 2),
            ]),
          ),
        ],
      ],
    );
  }

  Widget _chart(List<ChartSeries> series, MeasurementMetric metric, String unit) => LineChart(series, label: t('body.metrics.${metric.wire}'), unit: unit);

  ChartSeries _line(BodyStore store) => ChartSeries(
    label: t('body.metrics.${store.metric.wire}'),
    color: context.colors.strength,
    points: [for (final item in store.items) (date: item.date, value: item.value)],
  );

  /// The weight as its trend, with the weighings as dots around it.
  Widget _trend(BodyStore store) {
    final trend = weightTrend(store.items.map((item) => Weighing(item.date, item.value)));
    final rate = weeklyRate(trend, store.currentDate);
    String signed(double value) =>
        '${value > 0
            ? '+'
            : value < 0
            ? '−'
            : ''}${formatDecimal(value.abs(), 1)}';
    return Gaps(12, [
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(t('body.trend'), style: context.smallMuted),
          Text.rich(
            TextSpan(
              text: formatDecimal(trend.last.trend, 1),
              style: context.title.copyWith(fontSize: 34, height: 1.2, fontFeatures: tabular),
              children: [TextSpan(text: ' kg', style: context.smallMuted)],
            ),
          ),
          if (rate != null) Text(t('body.rate', {'value': signed(rate.perWeek), 'days': rate.days}), style: context.smallMuted),
        ],
      ),
      if (store.items.length >= 2)
        _chart(
          [
            ChartSeries(
              label: t('body.weighing'),
              color: context.colors.dimmed,
              mark: Mark.dots,
              points: [for (final point in trend) (date: point.date, value: point.value)],
            ),
            ChartSeries(
              label: t('body.trend'),
              color: context.colors.strength,
              plain: true,
              points: [for (final point in trend) (date: point.date, value: (point.trend * 100).round() / 100)],
            ),
          ],
          store.metric,
          'kg',
        ),
      Text(t('body.trendNote'), style: context.smallMuted),
    ]);
  }
}
