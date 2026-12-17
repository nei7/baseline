import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../features/auth/login_page.dart';
import '../features/auth/onboarding_page.dart';
import '../features/auth/register_page.dart';
import '../features/habits/habit_pages.dart';
import '../features/help/help_page.dart';
import '../features/plan/calendar_page.dart';
import '../features/plan/plan_page.dart';
import '../features/settings/settings_page.dart';
import '../features/today/today_page.dart';
import '../widgets/basics.dart';
import 'providers.dart';
import 'session.dart';
import 'shell.dart';

final _root = GlobalKey<NavigatorState>();

/// For what happens outside a screen: a tapped notification, a message with a way to go.
GoRouter? _router;
void openPath(String path) => _router?.push(path);

final routerProvider = Provider<GoRouter>((ref) {
  final session = ref.read(sessionProvider);
  final router = GoRouter(
    navigatorKey: _root,
    refreshListenable: session,
    redirect: (context, state) => _whereTo(session, state.uri),
    routes: [
      GoRoute(path: '/login', builder: (_, _) => const LoginPage()),
      GoRoute(path: '/register', builder: (_, _) => const RegisterPage()),
      GoRoute(path: '/onboarding', builder: (_, _) => const OnboardingPage()),
      ShellRoute(
        builder: (context, state, child) {
          // Counted from the route, not asked of the navigator: it learns of a new screen only after this.
          final canGoBack = _depth(GoRouter.of(context).routerDelegate.currentConfiguration.matches) > 1;
          return session.profile == null
              // Help is open to everybody; the tabs are not.
              ? Doorway(back: canGoBack, help: false, child: const HelpContent())
              : Shell(location: state.uri.path, canGoBack: canGoBack, child: child);
        },
        routes: [
          GoRoute(
            path: '/',
            pageBuilder: (_, _) => const NoTransitionPage(child: TodayPage()),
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
            pageBuilder: (_, _) => const NoTransitionPage(child: PlanPage()),
          ),
          GoRoute(path: '/plan/calendar', builder: (_, _) => const CalendarPage()),
          GoRoute(path: '/settings', builder: (_, _) => const SettingsPage()),
          GoRoute(
            path: '/help',
            builder: (_, _) => const PageBody(children: [HelpContent()]),
          ),
        ],
      ),
    ],
  );
  ref.onDispose(router.dispose);
  return _router = router;
});

int _depth(List<RouteMatchBase> matches) => matches.fold(0, (sum, match) => sum + (match is ShellRouteMatch ? _depth(match.matches) : 1));

/// Who may be where: nobody logged in sees logging in, registering and the help; somebody without
/// a profile answers the first questions first.
String? _whereTo(Session session, Uri uri) {
  final path = uri.path;
  if (path == '/help') return null;
  final outside = path == '/login' || path == '/register';
  if (session.me == null) return outside ? null : '/login';
  if (session.profile == null) return path == '/onboarding' ? null : '/onboarding';
  return outside || path == '/onboarding' ? '/' : null;
}
