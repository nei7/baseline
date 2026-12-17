import 'dart:math';

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

/// A column with even gaps, as wide as there is room. A child that shows nothing (a notice with
/// nothing to say, a card of a module not in use yet) takes no gap either, which is the difference
/// from a Column with spacing.
class Gaps extends MultiChildRenderObjectWidget {
  const Gaps(this.gap, List<Widget> children, {super.key}) : super(children: children);
  final double gap;

  @override
  RenderObject createRenderObject(BuildContext context) => _RenderGaps(gap);

  @override
  void updateRenderObject(BuildContext context, covariant RenderObject renderObject) => (renderObject as _RenderGaps).gap = gap;
}

class _Slot extends ContainerBoxParentData<RenderBox> {}

class _RenderGaps extends RenderBox with ContainerRenderObjectMixin<RenderBox, _Slot>, RenderBoxContainerDefaultsMixin<RenderBox, _Slot> {
  _RenderGaps(this._gap);

  double _gap;
  set gap(double value) {
    if (value == _gap) return;
    _gap = value;
    markNeedsLayout();
  }

  @override
  void setupParentData(RenderBox child) {
    if (child.parentData is! _Slot) child.parentData = _Slot();
  }

  /// The height of the heights, with a gap between those that are there.
  double _stacked(double Function(RenderBox child) heightOf, {void Function(RenderBox child, double top)? place}) {
    var bottom = 0.0;
    var empty = true;
    for (var child = firstChild; child != null; child = childAfter(child)) {
      final height = heightOf(child);
      final top = empty || height == 0 ? bottom : bottom + _gap;
      place?.call(child, top);
      if (height == 0) continue;
      bottom = top + height;
      empty = false;
    }
    return bottom;
  }

  double _widest(double Function(RenderBox child) widthOf) {
    var widest = 0.0;
    for (var child = firstChild; child != null; child = childAfter(child)) {
      widest = max(widest, widthOf(child));
    }
    return widest;
  }

  BoxConstraints _forChild(BoxConstraints constraints) =>
      constraints.hasBoundedWidth ? BoxConstraints.tightFor(width: constraints.maxWidth) : BoxConstraints(minWidth: constraints.minWidth);

  @override
  double computeMinIntrinsicWidth(double height) => _widest((child) => child.getMinIntrinsicWidth(double.infinity));
  @override
  double computeMaxIntrinsicWidth(double height) => _widest((child) => child.getMaxIntrinsicWidth(double.infinity));
  @override
  double computeMinIntrinsicHeight(double width) => _stacked((child) => child.getMinIntrinsicHeight(width));
  @override
  double computeMaxIntrinsicHeight(double width) => _stacked((child) => child.getMaxIntrinsicHeight(width));
  @override
  double? computeDistanceToActualBaseline(TextBaseline baseline) => defaultComputeDistanceToFirstActualBaseline(baseline);

  @override
  Size computeDryLayout(BoxConstraints constraints) {
    final inner = _forChild(constraints);
    final height = _stacked((child) => child.getDryLayout(inner).height);
    return constraints.constrain(Size(constraints.hasBoundedWidth ? constraints.maxWidth : _widest((child) => child.getDryLayout(inner).width), height));
  }

  @override
  void performLayout() {
    final inner = _forChild(constraints);
    final height = _stacked((child) {
      child.layout(inner, parentUsesSize: true);
      return child.size.height;
    }, place: (child, top) => (child.parentData! as _Slot).offset = Offset(0, top));
    size = constraints.constrain(Size(constraints.hasBoundedWidth ? constraints.maxWidth : _widest((child) => child.size.width), height));
  }

  @override
  bool hitTestChildren(BoxHitTestResult result, {required Offset position}) => defaultHitTestChildren(result, position: position);

  @override
  void paint(PaintingContext context, Offset offset) => defaultPaint(context, offset);
}
