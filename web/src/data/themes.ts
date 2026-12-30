/** Lichess theme tags offered as puzzle filters; the order defines the bit mask in puzzles.json. */
export const THEMES = ['mateIn1', 'mateIn2', 'mateIn3', 'fork', 'pin', 'skewer', 'discoveredAttack', 'hangingPiece', 'deflection', 'sacrifice', 'backRankMate', 'promotion', 'endgame'] as const;
export type Theme = (typeof THEMES)[number];
