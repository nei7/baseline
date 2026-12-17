/// The pieces every screen is built from. They stand for the Nuxt UI components of the web app.
library;

import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../app/theme.dart';
import '../i18n/texts.dart';

/// A column with even gaps.
class Gaps extends StatelessWidget {
  const Gaps(this.gap, this.children, {super.key, this.align = CrossAxisAlignment.stretch});
  final double gap;
  final List<Widget> children;
  final CrossAxisAlignment align;

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: align, mainAxisSize: MainAxisSize.min, spacing: gap, children: children);
}

/// The content of a screen: its title, what can be done about all of it, and the rest below.
class PageBody extends StatelessWidget {
  const PageBody({
    super.key,
    this.title,
    this.description,
    this.actions = const [],
    required this.children,
    this.gap = 16,
    this.onRefresh,
    this.controller,
    this.footer,
  });
  final String? title;
  final String? description;
  final List<Widget> actions;
  final List<Widget> children;
  final double gap;
  final Future<void> Function()? onRefresh;
  final ScrollController? controller;

  /// Stays at the bottom of the screen while the rest scrolls.
  final Widget? footer;

  @override
  Widget build(BuildContext context) {
    final scroll = SingleChildScrollView(
      controller: controller,
      physics: const AlwaysScrollableScrollPhysics(),
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 720),
          child: Gaps(gap, [
            if (title != null)
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Semantics(header: true, child: Text(title!, style: context.title)),
                        if (description != null)
                          Padding(
                            padding: const EdgeInsets.only(top: 4),
                            child: Text(description!, style: context.smallMuted),
                          ),
                      ],
                    ),
                  ),
                  if (actions.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(left: 12),
                      child: Row(spacing: 4, children: actions),
                    ),
                ],
              ),
            ...children,
          ]),
        ),
      ),
    );
    final refreshing = onRefresh == null ? scroll : RefreshIndicator(onRefresh: onRefresh!, child: scroll);
    return footer == null
        ? refreshing
        : Column(
            children: [
              Expanded(child: refreshing),
              footer!,
            ],
          );
  }
}

class AppCard extends StatelessWidget {
  const AppCard({super.key, required this.child, this.onTap, this.padding = const EdgeInsets.all(16), this.label});
  final Widget child;
  final VoidCallback? onTap;
  final EdgeInsets padding;

  /// Names the part of the screen for somebody who hears it.
  final String? label;

  @override
  Widget build(BuildContext context) {
    final shape = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(radius),
      side: BorderSide(color: context.colors.border),
    );
    return Semantics(
      label: label,
      container: label != null,
      explicitChildNodes: label != null,
      child: Material(
        color: Colors.transparent,
        shape: shape,
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(padding: padding, child: child),
        ),
      ),
    );
  }
}

/// The heading of a card or of a part of a screen, with what can be done about it at its end.
class Heading extends StatelessWidget {
  const Heading(this.text, {super.key, this.hint, this.trailing});
  final String text;
  final String? hint;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => Row(
    crossAxisAlignment: hint == null ? CrossAxisAlignment.center : CrossAxisAlignment.start,
    children: [
      Expanded(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Semantics(header: true, child: Text(text, style: context.strong)),
            if (hint != null)
              Padding(
                padding: const EdgeInsets.only(top: 2),
                child: Text(hint!, style: context.smallMuted),
              ),
          ],
        ),
      ),
      if (trailing != null) Padding(padding: const EdgeInsets.only(left: 12), child: trailing),
    ],
  );
}

enum Tone { primary, neutral, error, warning, success }

extension ToneColor on Tone {
  Color of(BuildContext context) => switch (this) {
    Tone.primary => context.colors.primary,
    Tone.neutral => context.colors.text,
    Tone.error => context.colors.error,
    Tone.warning => context.colors.warning,
    Tone.success => context.colors.success,
  };
}

enum Look { solid, soft, outline, ghost, link }

/// A button with words on it.
class Btn extends StatelessWidget {
  const Btn(
    this.label, {
    super.key,
    required this.onPressed,
    this.icon,
    this.trailing,
    this.look = Look.solid,
    this.tone = Tone.primary,
    this.loading = false,
    this.small = false,
    this.block = false,
    this.semanticLabel,
  });
  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final IconData? trailing;
  final Look look;
  final Tone tone;
  final bool loading;
  final bool small;

  /// As wide as there is room for.
  final bool block;
  final String? semanticLabel;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final color = tone.of(context);
    final onColor = switch (tone) {
      Tone.primary => c.onPrimary,
      Tone.error => c.onError,
      _ => c.background,
    };
    final (Color background, Color foreground) = switch (look) {
      Look.solid => (color, onColor),
      Look.soft => (color.withValues(alpha: 0.1), color),
      _ => (Colors.transparent, color),
    };
    final enabled = onPressed != null && !loading;
    final size = small ? 14.0 : 15.0;
    Widget? glyph;
    if (loading) {
      glyph = SizedBox.square(
        dimension: size,
        child: CircularProgressIndicator(strokeWidth: 2, color: foreground),
      );
    } else if (icon != null) {
      glyph = Icon(icon, size: size + 3);
    }
    final button = TextButton(
      onPressed: enabled ? onPressed : null,
      style: TextButton.styleFrom(
        backgroundColor: background,
        disabledBackgroundColor: background.withValues(alpha: background.a * 0.5),
        foregroundColor: foreground,
        disabledForegroundColor: foreground.withValues(alpha: 0.55),
        padding: EdgeInsets.symmetric(horizontal: look == Look.link ? 2 : (small ? 10 : 14), vertical: small ? 6 : 11),
        minimumSize: Size(0, small ? 34 : 44),
        textStyle: TextStyle(fontSize: size, fontWeight: FontWeight.w500, height: 1.2),
        side: look == Look.outline ? BorderSide(color: tone == Tone.neutral ? c.accented : color.withValues(alpha: 0.5)) : null,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
      ),
      child: Row(
        mainAxisSize: block ? MainAxisSize.max : MainAxisSize.min,
        mainAxisAlignment: MainAxisAlignment.center,
        spacing: 8,
        children: [
          ?glyph,
          Flexible(child: Text(label, textAlign: TextAlign.center)),
          if (trailing != null) Icon(trailing, size: size + 3),
        ],
      ),
    );
    return semanticLabel == null
        ? button
        : Semantics(
            container: true,
            label: semanticLabel,
            excludeSemantics: true,
            button: true,
            enabled: enabled,
            onTap: enabled ? onPressed : null,
            child: button,
          );
  }
}

/// A button with a sign only. [label] says what it does to somebody who hears the screen, and on a long press.
class IconBtn extends StatelessWidget {
  const IconBtn(
    this.icon, {
    super.key,
    required this.label,
    required this.onPressed,
    this.tone = Tone.neutral,
    this.size = 20,
    this.filled = false,
    this.outlined = false,
  });
  final IconData icon;
  final String label;
  final VoidCallback? onPressed;
  final Tone tone;
  final double size;
  final bool filled;
  final bool outlined;

  @override
  Widget build(BuildContext context) {
    final color = tone == Tone.neutral ? context.colors.muted : tone.of(context);
    return IconButton(
      icon: Icon(icon, size: size),
      tooltip: label,
      onPressed: onPressed,
      color: filled ? context.colors.onPrimary : color,
      style: IconButton.styleFrom(
        backgroundColor: filled ? color : null,
        side: outlined ? BorderSide(color: context.colors.accented) : null,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
      ),
    );
  }
}

/// Something the person should know, in a tinted box.
class Notice extends StatelessWidget {
  const Notice(this.title, {super.key, this.body, this.icon, this.tone = Tone.neutral, this.actions = const []});
  final String title;
  final String? body;
  final IconData? icon;
  final Tone tone;
  final List<Widget> actions;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final color = tone.of(context);
    return Semantics(
      container: true,
      liveRegion: tone == Tone.error || tone == Tone.warning,
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: tone == Tone.neutral ? c.elevated.withValues(alpha: 0.6) : color.withValues(alpha: 0.1),
          borderRadius: BorderRadius.circular(radius),
          border: Border.all(color: tone == Tone.neutral ? c.border : color.withValues(alpha: 0.25)),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          spacing: 10,
          children: [
            if (icon != null) Icon(icon, size: 20, color: tone == Tone.neutral ? c.muted : color),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: context.small.copyWith(fontWeight: FontWeight.w500, color: tone == Tone.neutral ? c.highlighted : color),
                  ),
                  if (body != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Text(body!, style: context.small),
                    ),
                  if (actions.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(top: 10),
                      child: Wrap(spacing: 8, runSpacing: 8, children: actions),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// A small word next to something: a state, a kind.
class Pill extends StatelessWidget {
  const Pill(this.label, {super.key, this.tone = Tone.neutral, this.icon});
  final String label;
  final Tone tone;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final color = tone == Tone.neutral ? c.text : tone.of(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
      decoration: BoxDecoration(color: tone == Tone.neutral ? c.elevated : color.withValues(alpha: 0.1), borderRadius: BorderRadius.circular(6)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        spacing: 4,
        children: [
          if (icon != null) Icon(icon, size: 12, color: color),
          Flexible(
            child: Text(
              label,
              style: TextStyle(fontSize: 12, height: 1.35, fontWeight: FontWeight.w500, color: color),
            ),
          ),
        ],
      ),
    );
  }
}

/// The mark of an area: its colour, never its name in that colour.
class Dot extends StatelessWidget {
  const Dot(this.color, {super.key, this.size = 10});
  final Color color;
  final double size;

  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    decoration: BoxDecoration(color: color, shape: BoxShape.circle),
  );
}

/// How far something is, from 0 to 1.
class Bar extends StatelessWidget {
  const Bar(this.value, {super.key, this.color, this.height = 8, this.label});
  final double value;
  final Color? color;
  final double height;
  final String? label;

  @override
  Widget build(BuildContext context) => ClipRRect(
    borderRadius: BorderRadius.circular(height),
    child: LinearProgressIndicator(
      value: value.isNaN ? 0 : value.clamp(0, 1),
      minHeight: height,
      color: color ?? context.colors.primary,
      backgroundColor: context.colors.elevated,
      semanticsLabel: label,
    ),
  );
}

/// What a screen shows while it waits for its first answer, or when none came.
class Waiting extends StatelessWidget {
  const Waiting({super.key, this.errorKey, this.onRetry});
  final String? errorKey;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) => errorKey == null
      ? Padding(
          padding: const EdgeInsets.symmetric(vertical: 24),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            spacing: 10,
            children: [
              const SizedBox.square(dimension: 16, child: CircularProgressIndicator(strokeWidth: 2)),
              Text(t('common.loading'), style: context.smallMuted),
            ],
          ),
        )
      : Notice(
          t(errorKey!),
          icon: LucideIcons.circleAlert,
          tone: errorKey == 'errors.network' ? Tone.warning : Tone.error,
          actions: [if (onRetry != null) Btn(t('common.retry'), onPressed: onRetry, look: Look.outline, tone: Tone.neutral, small: true)],
        );
}

/// Nothing here yet, and what to do about it.
class Empty extends StatelessWidget {
  const Empty(this.title, {super.key, this.body, this.icon, this.action});
  final String title;
  final String? body;
  final IconData? icon;
  final Widget? action;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 24, horizontal: 8),
    child: Column(
      children: [
        if (icon != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: Icon(icon, size: 32, color: context.colors.dimmed),
          ),
        Text(title, style: context.strong, textAlign: TextAlign.center),
        if (body != null)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text(body!, style: context.smallMuted, textAlign: TextAlign.center),
          ),
        if (action != null) Padding(padding: const EdgeInsets.only(top: 16), child: action),
      ],
    ),
  );
}

/// Rows with a line between them.
class Rows extends StatelessWidget {
  const Rows(this.children, {super.key, this.gap = 12});
  final List<Widget> children;
  final double gap;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    mainAxisSize: MainAxisSize.min,
    children: [
      for (final (index, child) in children.indexed) ...[
        if (index > 0)
          Padding(
            padding: EdgeInsets.symmetric(vertical: gap),
            child: const Divider(),
          ),
        child,
      ],
    ],
  );
}

/// Something folded away until it is asked for.
class Fold extends StatefulWidget {
  const Fold(this.label, {super.key, required this.child, this.open = false});
  final String label;
  final Widget child;
  final bool open;

  @override
  State<Fold> createState() => _FoldState();
}

class _FoldState extends State<Fold> {
  late bool _open = widget.open;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Semantics(
        container: true,
        expanded: _open,
        child: Btn(
          widget.label,
          onPressed: () => setState(() => _open = !_open),
          look: Look.link,
          tone: Tone.neutral,
          small: true,
          trailing: _open ? LucideIcons.chevronUp : LucideIcons.chevronDown,
        ),
      ),
      if (_open) Padding(padding: const EdgeInsets.only(top: 8), child: widget.child),
    ],
  );
}
