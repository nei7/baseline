import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../features/assistant/assistant_store.dart';
import '../features/kitchen/kitchen_timers.dart';
import '../i18n/texts.dart';
import '../widgets/basics.dart';
import '../widgets/logo.dart';
import 'providers.dart';
import 'theme.dart';

/// The tabs at the bottom: what is done every day. Habits are ticked off on the first one.
final _tabs = [
  (path: '/', label: 'nav.today', icon: LucideIcons.sun),
  (path: '/plan', label: 'nav.plan', icon: LucideIcons.calendarCheck),
  (path: '/training', label: 'nav.training', icon: LucideIcons.dumbbell),
  (path: '/nutrition', label: 'nav.nutrition', icon: LucideIcons.utensils),
  (path: '/mind', label: 'nav.mind', icon: LucideIcons.brain),
];

bool isTab(String path) => _tabs.any((tab) => tab.path == path);

/// The frame around every screen of a logged-in person. Help in a crisis is named in words and is
/// there on each of them.
class Shell extends ConsumerWidget {
  const Shell({super.key, required this.location, required this.canGoBack, required this.child});
  final String location;
  final bool canGoBack;
  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final stale = ref.watch(sessionProvider.select((session) => session.stale));
    // Whether there is an assistant at all depends on the server: without a key nothing points to it.
    final assistant = ref.watch(assistantProvider.select((store) => store.state?.available ?? false));
    final tab = _tabs.indexWhere(
      (tab) => tab.path == '/' ? location == '/' || location.startsWith('/habits') || location.startsWith('/progress') : location.startsWith(tab.path),
    );
    return PopScope(
      // From another tab the first press leads to the first one, the next one out of the app.
      canPop: canGoBack || location == '/',
      onPopInvokedWithResult: (left, _) {
        if (!left) context.go('/');
      },
      child: Scaffold(
        appBar: AppBar(
          toolbarHeight: 52,
          automaticallyImplyLeading: false,
          titleSpacing: canGoBack ? 4 : 16,
          title: canGoBack
              ? IconBtn(LucideIcons.arrowLeft, label: t('common.back'), onPressed: () => context.pop(), size: 22)
              : Row(
                  mainAxisSize: MainAxisSize.min,
                  spacing: 8,
                  children: [
                    const Logo(size: 24),
                    Text(t('app.name'), style: context.strong),
                  ],
                ),
          actions: [
            Btn(
              t('nav.helpShort'),
              icon: LucideIcons.lifeBuoy,
              look: Look.ghost,
              tone: Tone.neutral,
              small: true,
              semanticLabel: t('nav.help'),
              onPressed: location == '/help' ? null : () => context.push('/help'),
            ),
            if (assistant)
              IconBtn(LucideIcons.sparkles, label: t('nav.assistant'), onPressed: location.startsWith('/assistant') ? null : () => context.push('/assistant')),
            IconBtn(LucideIcons.settings, label: t('nav.settings'), onPressed: location == '/settings' ? null : () => context.push('/settings')),
            const SizedBox(width: 4),
          ],
        ),
        body: Column(
          children: [
            if (stale)
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
                child: Notice(t('errors.offlineTitle'), body: t('errors.network'), icon: LucideIcons.wifiOff, tone: Tone.warning),
              ),
            Expanded(child: child),
            const KitchenTimersBar(),
          ],
        ),
        bottomNavigationBar: DecoratedBox(
          decoration: BoxDecoration(
            border: Border(top: BorderSide(color: context.colors.border)),
          ),
          child: NavigationBarTheme(
            // On the settings or the help screen no tab is the current one.
            data: NavigationBarTheme.of(context).copyWith(
              indicatorColor: tab < 0 ? Colors.transparent : null,
              iconTheme: tab < 0 ? WidgetStatePropertyAll(IconThemeData(size: 22, color: context.colors.muted)) : null,
              labelTextStyle: tab < 0 ? WidgetStatePropertyAll(context.tiny.copyWith(fontWeight: FontWeight.w500)) : null,
            ),
            child: NavigationBar(
              selectedIndex: tab < 0 ? 0 : tab,
              onDestinationSelected: (index) => context.go(_tabs[index].path),
              destinations: [for (final tab in _tabs) NavigationDestination(icon: Icon(tab.icon), label: t(tab.label))],
            ),
          ),
        ),
      ),
    );
  }
}

/// Screens before the app proper: logging in, registering, the first questions.
class Doorway extends StatelessWidget {
  const Doorway({super.key, required this.child, this.help = true, this.back = false});
  final Widget child;
  final bool help;
  final bool back;

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: back
        ? AppBar(
            toolbarHeight: 52,
            automaticallyImplyLeading: false,
            titleSpacing: 4,
            title: IconBtn(LucideIcons.arrowLeft, label: t('common.back'), onPressed: () => context.pop(), size: 22),
          )
        : null,
    body: SafeArea(
      child: SingleChildScrollView(
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        padding: EdgeInsets.fromLTRB(16, back ? 8 : 40, 16, 24),
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 448),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  spacing: 10,
                  children: [
                    const Logo(size: 36),
                    Text(t('app.name'), style: context.strong.copyWith(fontSize: 20)),
                  ],
                ),
                Padding(
                  padding: const EdgeInsets.only(top: 8, bottom: 32),
                  child: Text(t('app.tagline'), style: context.smallMuted, textAlign: TextAlign.center),
                ),
                child,
                if (help)
                  Padding(
                    padding: const EdgeInsets.only(top: 32),
                    child: Center(
                      child: Btn(t('nav.help'), icon: LucideIcons.lifeBuoy, look: Look.link, tone: Tone.neutral, onPressed: () => context.push('/help')),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}
