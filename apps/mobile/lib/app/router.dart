import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../domain/weeks.dart';
import '../features/assistant/assistant_pages.dart';
import '../features/assistant/week_page.dart';
import '../features/auth/login_page.dart';
import '../features/auth/onboarding_page.dart';
import '../features/auth/register_page.dart';
import '../features/habits/habit_pages.dart';
import '../features/kitchen/cook_page.dart';
import '../features/kitchen/meal_plan_pages.dart';
import '../features/kitchen/recipe_pages.dart';
import '../features/kitchen/shopping_page.dart';
import '../features/mind/journal_pages.dart';
import '../features/mind/mind_page.dart';
import '../features/nights/signals_page.dart';
import '../features/nights/sleep_page.dart';
import '../features/nights/strap_page.dart';
import '../features/nutrition/nutrients_page.dart';
import '../features/nutrition/nutrition_page.dart';
import '../features/nutrition/targets_page.dart';
import '../features/plan/calendar_page.dart';
import '../features/plan/plan_page.dart';
import '../features/progress/progress_page.dart';
import '../features/scores/recovery_page.dart';
import '../features/settings/settings_page.dart';
import '../features/time/time_page.dart';
import '../features/today/today_page.dart';
import '../features/training/body_page.dart';
import '../features/training/exercise_pages.dart';
import '../features/training/program_pages.dart';
import '../features/training/training_page.dart';
import '../features/training/workout_page.dart';
import 'providers.dart';
import 'session.dart';
import 'shell.dart';
import 'transitions.dart';
import 'unsaved.dart';

final _root = GlobalKey<NavigatorState>();

/// For what happens outside a screen: a tapped notification, a message with a way to go.
GoRouter? _router;
void openPath(String path) {
  final router = _router;
  // Already there: the person tapped the notification to come back to what they were doing.
  if (router == null || router.state.uri == Uri.parse(path)) return;
  // A tab may be asked for with something to show in it: `/?habit=…`.
  if (isTab(Uri.parse(path).path)) {
    router.go(path);
  } else if (router.state.uri.path == Uri.parse(path).path) {
    // Another step of the same dish: turn the page instead of opening the dish once more.
    router.replace<void>(path);
  } else {
    unawaited(router.push(path));
  }
}

final routerProvider = Provider<GoRouter>((ref) {
  final session = ref.read(sessionProvider);
  final router = GoRouter(
    navigatorKey: _root,
    refreshListenable: session,
    redirect: (context, state) => _whereTo(session, state.uri),
    // A place this version does not know: the day is a better answer than an error in English.
    onException: (_, _, router) => router.go('/'),
    routes: [
      GoRoute(path: '/login', builder: (_, _) => const LoginPage()),
      GoRoute(path: '/register', builder: (_, _) => const RegisterPage()),
      GoRoute(path: '/onboarding', builder: (_, _) => const OnboardingPage()),
      ShellRoute(
        builder: (context, state, child) => Shell(location: state.uri.path, canGoBack: _canGoBack(context), child: child),
        routes: [
          GoRoute(
            path: '/',
            pageBuilder: (_, state) => NoTransitionPage(
              child: ScreenGround(
                child: TodayPage(habit: state.uri.queryParameters['habit'], checkin: state.uri.queryParameters.containsKey('checkin')),
              ),
            ),
          ),
          GoRoute(path: '/habits', builder: (_, _) => const HabitsPage()),
          GoRoute(path: '/habits/library', builder: (_, _) => const HabitLibraryPage()),
          GoRoute(
            path: '/habits/new',
            builder: (_, state) => NewHabitPage(templateId: state.uri.queryParameters['template']),
          ),
          GoRoute(path: '/habits/:id', builder: (_, state) => HabitPage(state.pathParameters['id']!)),
          GoRoute(
            path: '/plan',
            pageBuilder: (_, _) => const NoTransitionPage(child: ScreenGround(child: PlanPage())),
          ),
          GoRoute(path: '/plan/calendar', builder: (_, _) => const CalendarPage()),
          GoRoute(
            path: '/training',
            pageBuilder: (_, _) => const NoTransitionPage(child: ScreenGround(child: TrainingPage())),
          ),
          GoRoute(path: '/training/workout/:id', builder: (_, state) => WorkoutPage(state.pathParameters['id']!)),
          GoRoute(path: '/training/programs', builder: (_, _) => const ProgramsPage()),
          GoRoute(path: '/training/programs/new', builder: (_, _) => const NewProgramPage()),
          GoRoute(path: '/training/programs/:id', builder: (_, state) => ProgramPage(state.pathParameters['id']!)),
          GoRoute(path: '/training/exercises', builder: (_, _) => const ExercisesPage()),
          GoRoute(path: '/training/exercises/:id', builder: (_, state) => ExercisePage(state.pathParameters['id']!)),
          GoRoute(path: '/training/history', builder: (_, _) => const TrainingHistoryPage()),
          GoRoute(path: '/training/body', builder: (_, _) => const BodyPage()),
          GoRoute(
            path: '/nutrition',
            pageBuilder: (_, _) => const NoTransitionPage(child: ScreenGround(child: NutritionPage())),
          ),
          GoRoute(path: '/nutrition/targets', builder: (_, _) => const TargetsPage()),
          GoRoute(path: '/nutrition/nutrients', builder: (_, _) => const NutrientsPage()),
          GoRoute(
            path: '/nutrition/shopping',
            builder: (_, state) => ShoppingPage(list: state.uri.queryParameters['list']),
          ),
          GoRoute(path: '/nutrition/plans', builder: (_, _) => const MealPlansPage()),
          GoRoute(path: '/nutrition/plans/:id', builder: (_, state) => MealPlanPage(state.pathParameters['id']!)),
          GoRoute(path: '/nutrition/recipes', builder: (_, _) => const RecipesPage()),
          GoRoute(
            path: '/nutrition/recipes/new',
            onExit: (context, _) => mayLeave(context),
            builder: (_, state) => NewRecipePage(from: state.uri.queryParameters['from']),
          ),
          GoRoute(path: '/nutrition/recipes/:id', builder: (_, state) => RecipePage(state.pathParameters['id']!)),
          GoRoute(
            path: '/nutrition/recipes/:id/edit',
            onExit: (context, _) => mayLeave(context),
            builder: (_, state) => EditRecipePage(state.pathParameters['id']!),
          ),
          GoRoute(
            path: '/nutrition/recipes/:id/cook',
            builder: (_, state) => CookPage(
              state.pathParameters['id']!,
              portions: int.tryParse(state.uri.queryParameters['portions'] ?? ''),
              step: int.tryParse(state.uri.queryParameters['step'] ?? '') ?? 0,
            ),
          ),
          GoRoute(
            path: '/mind',
            pageBuilder: (_, _) => const NoTransitionPage(child: ScreenGround(child: MindPage())),
          ),
          GoRoute(path: '/mind/sleep', builder: (_, _) => const SleepPage()),
          GoRoute(path: '/mind/signals', builder: (_, _) => const SignalsPage()),
          GoRoute(path: '/mind/recovery', builder: (_, _) => const RecoveryPage()),
          GoRoute(path: '/mind/time', builder: (_, _) => const TimePage()),
          GoRoute(
            path: '/mind/journal/new',
            onExit: (context, _) => mayLeave(context),
            builder: (_, state) => NewJournalEntryPage(kind: state.uri.queryParameters['kind']),
          ),
          GoRoute(path: '/mind/journal/:id', onExit: (context, _) => mayLeave(context), builder: (_, state) => JournalEntryPage(state.pathParameters['id']!)),
          GoRoute(path: '/assistant', builder: (_, _) => const AssistantPage()),
          GoRoute(path: '/assistant/settings', builder: (_, _) => const AssistantSettingsPage()),
          // Any day leads to the Monday of its week, and a week that has not begun to the one that is going on.
          GoRoute(path: '/assistant/week', builder: (_, _) => WeekPage(weekAt(null, session.today()))),
          GoRoute(path: '/assistant/week/:date', builder: (_, state) => WeekPage(weekAt(state.pathParameters['date'], session.today()))),
          GoRoute(path: '/assistant/:id', builder: (_, state) => ConversationPage(state.pathParameters['id']!)),
          GoRoute(path: '/progress', builder: (_, _) => const ProgressPage()),
          GoRoute(path: '/settings', builder: (_, _) => const SettingsPage()),
          GoRoute(path: '/settings/strap', builder: (_, _) => const StrapPage()),
        ],
      ),
    ],
  );
  ref.onDispose(router.dispose);
  return _router = router;
});

// Counted from the route, not asked of the navigator: it learns of a new screen only after this.
bool _canGoBack(BuildContext context) => _depth(GoRouter.of(context).routerDelegate.currentConfiguration.matches) > 1;

int _depth(List<RouteMatchBase> matches) => matches.fold(0, (sum, match) => sum + (match is ShellRouteMatch ? _depth(match.matches) : 1));

/// Who may be where: somebody not logged in sees logging in and registering; somebody without a
/// profile answers the first questions first.
String? _whereTo(Session session, Uri uri) {
  final path = uri.path;
  final outside = path == '/login' || path == '/register';
  if (session.me == null) return outside ? null : '/login';
  if (session.profile == null) return path == '/onboarding' ? null : '/onboarding';
  return outside || path == '/onboarding' ? '/' : null;
}
