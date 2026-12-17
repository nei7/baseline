import 'package:flutter/material.dart';

/// Three bars rising from a line: the line is the baseline, the bars are the days.
class Logo extends StatelessWidget {
  const Logo({super.key, required this.size});
  final double size;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: CustomPaint(size: Size.square(size), painter: const _LogoPainter()),
  );
}

class _LogoPainter extends CustomPainter {
  const _LogoPainter();

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 100);
    void box(double x, double y, double width, double height, double round, Color color) =>
        canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(x, y, width, height), Radius.circular(round)), Paint()..color = color);
    box(0, 0, 100, 100, 22, const Color(0xFF0F766E));
    box(20, 74, 60, 6, 3, Colors.white);
    box(24, 50, 12, 18, 3.5, Colors.white);
    box(44, 38, 12, 30, 3.5, Colors.white);
    box(64, 24, 12, 44, 3.5, Colors.white);
  }

  @override
  bool shouldRepaint(_LogoPainter old) => false;
}
