/// How good a food is for health, from 1 to 100, by Food Compass 2.0: the words for it. The same as
/// packages/shared/src/domain/food-score.ts. The score itself is counted on the server, which has
/// the tables for it: the phone only shows what the server said.
library;

/// The three of the paper: food to be encouraged, to be eaten in moderation, and to be kept small.
enum ScoreBand { often, moderate, seldom }

/// The lowest score of each band.
const bandFrom = {ScoreBand.often: 70, ScoreBand.moderate: 31, ScoreBand.seldom: 1};

ScoreBand scoreBand(int value) => ScoreBand.values.firstWhere((band) => value >= bandFrom[band]!, orElse: () => ScoreBand.seldom);
