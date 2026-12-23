import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../api/schema.g.dart';
import 'transitions.dart';

/// The colours of the app: the zinc greys and the one teal of the web app (assets/css/main.css),
/// by what they are for.
@immutable
class AppColors extends ThemeExtension<AppColors> {
  const AppColors({
    required this.background,
    required this.elevated,
    required this.accented,
    required this.border,
    required this.highlighted,
    required this.text,
    required this.muted,
    required this.dimmed,
    required this.primary,
    required this.onPrimary,
    required this.error,
    required this.onError,
    required this.warning,
    required this.success,
    required this.strength,
    required this.nutrition,
    required this.mind,
    required this.organisation,
    required this.stages,
    required this.zones,
    required this.levels,
  });

  final Color background;

  /// Something that stands out from the background: a chosen tab, an empty bar.
  final Color elevated;
  final Color accented;
  final Color border;

  /// Headings and what matters most.
  final Color highlighted;
  final Color text;

  /// Said next to something more important.
  final Color muted;
  final Color dimmed;
  final Color primary;
  final Color onPrimary;
  final Color error;
  final Color onError;
  final Color warning;
  final Color success;

  // The four areas: a categorical palette validated for colour-blind safety in this order, for
  // each of the two backgrounds. It fills marks (bars, dots), never text.
  final Color strength;
  final Color nutrition;
  final Color mind;
  final Color organisation;

  // The stages of sleep (awake, REM, light, deep) and the zones of effort (light, moderate, vigorous,
  // near the maximum) have an order, so each is one hue in four steps of lightness, checked as an
  // ordered ramp on each of the two backgrounds. The same steps as in the web app.
  final List<Color> stages;
  final List<Color> zones;

  // A low, a usual and a high score or level: one hue in three steps of lightness, in an order, and
  // never a red. The word next to the number says the same, so the colour is the second sign.
  final List<Color> levels;

  Color area(Area area) => switch (area) {
    Area.strength => strength,
    Area.nutrition => nutrition,
    Area.mind => mind,
    Area.organisation => organisation,
  };

  static const light = AppColors(
    background: Color(0xFFFFFFFF),
    elevated: Color(0xFFF4F4F5),
    accented: Color(0xFFE4E4E7),
    border: Color(0xFFE4E4E7),
    highlighted: Color(0xFF18181B),
    text: Color(0xFF3F3F46),
    muted: Color(0xFF71717B),
    dimmed: Color(0xFF71717B),
    primary: Color(0xFF0F766E),
    onPrimary: Color(0xFFFFFFFF),
    error: Color(0xFFC10007),
    onError: Color(0xFFFFFFFF),
    warning: Color(0xFF973C00),
    success: Color(0xFF008236),
    strength: Color(0xFFF47230),
    nutrition: Color(0xFF00B894),
    mind: Color(0xFF257DE0),
    organisation: Color(0xFFF2A600),
    stages: [Color(0xFF84B9F3), Color(0xFF338CED), Color(0xFF1B64BE), Color(0xFF0E3D7E)],
    zones: [Color(0xFFFE9A6D), Color(0xFFEE6C29), Color(0xFFBD4C02), Color(0xFF893500)],
    levels: [Color(0xFF84B9F3), Color(0xFF338CED), Color(0xFF0E3D7E)],
  );

  static const dark = AppColors(
    background: Color(0xFF09090B),
    elevated: Color(0xFF27272A),
    accented: Color(0xFF3F3F46),
    border: Color(0xFF27272A),
    highlighted: Color(0xFFFFFFFF),
    text: Color(0xFFE4E4E7),
    muted: Color(0xFF9F9FA9),
    dimmed: Color(0xFF9F9FA9),
    primary: Color(0xFF00D5BE),
    onPrimary: Color(0xFF09090B),
    error: Color(0xFFFF6467),
    onError: Color(0xFF09090B),
    warning: Color(0xFFFFB900),
    success: Color(0xFF05DF72),
    strength: Color(0xFFE76624),
    nutrition: Color(0xFF00A888),
    mind: Color(0xFF338CED),
    organisation: Color(0xFFD28E05),
    stages: [Color(0xFF1757AC), Color(0xFF257DE0), Color(0xFF6AABF1), Color(0xFFB6D5F8)],
    zones: [Color(0xFF8E3500), Color(0xFFC34D01), Color(0xFFF16F30), Color(0xFFFFAE8B)],
    levels: [Color(0xFF1757AC), Color(0xFF338CED), Color(0xFFB6D5F8)],
  );

  @override
  AppColors copyWith() => this;

  @override
  AppColors lerp(AppColors? other, double t) => t < 0.5 ? this : other ?? this;
}

/// The corner of cards and fields.
const radius = 10.0;

extension ThemeOf on BuildContext {
  AppColors get colors => Theme.of(this).extension<AppColors>()!;

  /// `text-sm`, the size most of the app is written in.
  TextStyle get small => TextStyle(fontSize: 14, height: 1.45, letterSpacing: 0, color: colors.text);
  TextStyle get smallMuted => small.copyWith(color: colors.muted);
  TextStyle get tiny => TextStyle(fontSize: 12, height: 1.4, letterSpacing: 0, color: colors.muted);
  TextStyle get body => TextStyle(fontSize: 16, height: 1.45, letterSpacing: 0, color: colors.text);

  /// The title of a card, or of an item.
  TextStyle get strong => TextStyle(fontSize: 16, height: 1.4, letterSpacing: 0, fontWeight: FontWeight.w600, color: colors.highlighted);
  TextStyle get title => TextStyle(fontSize: 24, height: 1.25, fontWeight: FontWeight.w600, letterSpacing: -0.4, color: colors.highlighted);
}

/// Numbers in columns stand under each other.
const tabular = [FontFeature.tabularFigures()];

ThemeData appTheme(Brightness brightness) {
  final dark = brightness == Brightness.dark;
  final c = dark ? AppColors.dark : AppColors.light;
  final scheme = ColorScheme(
    brightness: brightness,
    primary: c.primary,
    onPrimary: c.onPrimary,
    secondary: c.primary,
    onSecondary: c.onPrimary,
    error: c.error,
    onError: c.onError,
    surface: c.background,
    onSurface: c.text,
    onSurfaceVariant: c.muted,
    outline: c.accented,
    outlineVariant: c.border,
    surfaceContainerHighest: c.elevated,
    surfaceContainerHigh: dark ? const Color(0xFF18181B) : c.background,
    surfaceContainer: dark ? const Color(0xFF18181B) : c.background,
    surfaceContainerLow: dark ? const Color(0xFF18181B) : c.background,
    inverseSurface: c.highlighted,
    onInverseSurface: c.background,
    inversePrimary: dark ? AppColors.light.primary : AppColors.dark.primary,
  );
  final border = OutlineInputBorder(
    borderRadius: BorderRadius.circular(radius),
    borderSide: BorderSide(color: c.accented),
  );
  return ThemeData(
    colorScheme: scheme,
    // Material spaces its letters out; the web app does not.
    typography: Typography.material2021(colorScheme: scheme).copyWith(englishLike: Typography.englishLike2021.apply(letterSpacingFactor: 0)),
    scaffoldBackgroundColor: c.background,
    pageTransitionsTheme: const PageTransitionsTheme(builders: {TargetPlatform.android: ScreenTransitions()}),
    extensions: [c],
    splashFactory: InkSparkle.splashFactory,
    dividerTheme: DividerThemeData(color: c.border, thickness: 1, space: 1),
    appBarTheme: AppBarTheme(
      backgroundColor: c.background,
      surfaceTintColor: Colors.transparent,
      foregroundColor: c.highlighted,
      elevation: 0,
      scrolledUnderElevation: 0,
      systemOverlayStyle: (dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark).copyWith(
        statusBarColor: Colors.transparent,
        systemNavigationBarColor: Colors.transparent,
        systemNavigationBarIconBrightness: dark ? Brightness.light : Brightness.dark,
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      isDense: true,
      // So that a unit is there before anything is typed.
      floatingLabelBehavior: FloatingLabelBehavior.always,
      contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
      border: border,
      enabledBorder: border,
      disabledBorder: border.copyWith(borderSide: BorderSide(color: c.border)),
      focusedBorder: border.copyWith(borderSide: BorderSide(color: c.primary, width: 2)),
      errorBorder: border.copyWith(borderSide: BorderSide(color: c.error)),
      focusedErrorBorder: border.copyWith(borderSide: BorderSide(color: c.error, width: 2)),
      hintStyle: TextStyle(color: c.dimmed, fontWeight: FontWeight.normal),
      suffixStyle: TextStyle(color: c.muted, fontSize: 14),
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: scheme.surfaceContainerLow,
      surfaceTintColor: Colors.transparent,
      dragHandleColor: c.accented,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: scheme.surfaceContainerLow,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: dark ? const Color(0xFF27272A) : const Color(0xFF18181B),
      contentTextStyle: const TextStyle(color: Colors.white, fontSize: 14),
      actionTextColor: AppColors.dark.primary,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(radius)),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: c.background,
      surfaceTintColor: Colors.transparent,
      indicatorColor: c.primary.withValues(alpha: 0.12),
      height: 64,
      iconTheme: WidgetStateProperty.resolveWith((states) => IconThemeData(size: 22, color: states.contains(WidgetState.selected) ? c.primary : c.muted)),
      labelTextStyle: WidgetStateProperty.resolveWith(
        (states) => TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: states.contains(WidgetState.selected) ? c.primary : c.muted),
      ),
    ),
    switchTheme: SwitchThemeData(
      thumbColor: WidgetStateProperty.resolveWith((states) => states.contains(WidgetState.selected) ? c.onPrimary : c.background),
      trackColor: WidgetStateProperty.resolveWith((states) => states.contains(WidgetState.selected) ? c.primary : c.accented),
      trackOutlineColor: const WidgetStatePropertyAll(Colors.transparent),
    ),
    progressIndicatorTheme: ProgressIndicatorThemeData(color: c.primary, linearTrackColor: c.elevated),
    textSelectionTheme: TextSelectionThemeData(cursorColor: c.primary, selectionColor: c.primary.withValues(alpha: 0.25), selectionHandleColor: c.primary),
  );
}
