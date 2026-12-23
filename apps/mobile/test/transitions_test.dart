import 'dart:async';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/app/transitions.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/features/mind/mind_page.dart';
import 'package:baseline/features/settings/settings_page.dart';
import 'package:baseline/features/today/today_store.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/widgets/more.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/app.dart';

const _start = LevelProgress(level: 1, xp: 0, intoLevel: 0, levelSpan: 100, fraction: 0);

const _habit = TodayHabit(
  habit: Habit(
    id: 'water',
    name: 'Woda',
    area: Area.nutrition,
    kind: HabitKind.boolean,
    unit: null,
    target: null,
    minimalTarget: null,
    minimalLabel: null,
    schedule: HabitScheduleDaily(),
    cue: null,
    templateId: null,
    auto: null,
    rule: null,
    time: null,
    startDate: '2026-12-01',
    position: 0,
    archivedAt: null,
    createdAt: '2026-12-01T08:00:00.000Z',
  ),
  log: null,
  due: true,
  counted: null,
  stats: HabitStats(consistency: null, kept: 0, expected: 0, streak: 0, streakUnit: StreakUnit.days, keptThisWeek: 0),
);

void main() {
  setUpAll(prepare);

  testWidgets('a screen that opens over a tab does not let it show through', (tester) async {
    final phone = await openAt(tester, '/mind', {});
    // How much of a screen is seen: its own opacity times that of everything around it.
    double seen(Type page) => tester
        .widgetList<FadeTransition>(find.ancestor(of: find.byType(page), matching: find.byType(FadeTransition)))
        .fold(1, (seen, fade) => seen * fade.opacity.value);

    expect(find.ancestor(of: find.byType(MindPage), matching: find.byType(ScreenGround)), findsWidgets);
    final router = phone.container.read(routerProvider);
    unawaited(router.push('/settings'));
    await tester.pump();
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 150));
    expect(find.ancestor(of: find.byType(SettingsPage), matching: find.byType(ScreenGround)), findsWidgets);
    expect(seen(MindPage), 0, reason: 'the tab is gone before the new screen is half there');
    expect(seen(SettingsPage), inExclusiveRange(0, 1));
    await tester.pump(const Duration(seconds: 1));
    expect(seen(SettingsPage), 1);

    router.pop();
    await tester.pump();
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 150));
    expect(seen(SettingsPage), 0);
    await tester.pump(const Duration(seconds: 1));
    expect(seen(MindPage), 1);
    await close(tester, phone);
  });

  testWidgets('ticking a habit off does not move the screen while the server answers', (tester) async {
    final today = dateOf(DateTime.now());
    Today day = Today(
      date: today,
      mode: DayMode.normal,
      checkin: null,
      habits: const [_habit],
      progress: const Progress(
        overall: _start,
        areas: AreaLevels(strength: _start, nutrition: _start, mind: _start, organisation: _start),
      ),
    );
    final answer = Completer<Map<String, Object?>>();
    final phone = await openAt(tester, '/mind', {'GET /api/v1/today': (_) => day.toJson(), 'PUT /api/v1/habits/water/logs/*': (_) => answer.future});
    day = day.copyWith(date: phone.container.read(sessionProvider).today());
    phone.container.read(routerProvider).go('/');
    await settle(tester);
    final tick = find.byType(RoundTick);
    final place = tester.getTopLeft(tick);
    await tester.tap(tick);
    await settle(tester);
    expect(phone.container.read(outboxProvider).pending, 1);
    expect(tester.widget<RoundTick>(tick).on, isTrue);
    expect(tester.getTopLeft(tick), place);

    // With no answer for longer the person is told.
    await tester.pump(const Duration(seconds: 1));
    expect(find.text(t('sync.pending', {}, 1)), findsOneWidget);
    answer.complete({});
    await settle(tester);
    expect(find.text(t('sync.pending', {}, 1)), findsNothing);
    expect(phone.container.read(todayProvider).day, isNotNull);
    await close(tester, phone);
  });
}
