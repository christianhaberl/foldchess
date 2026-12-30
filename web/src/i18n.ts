import { getSettings } from './store.ts';

const T = {
  boardLabel: ['Chess board. Arrow keys move, Enter selects.', 'Schachbrett. Pfeiltasten bewegen, Enter wählt.'],
  promote: ['Promote to', 'Umwandeln in'], white: ['White', 'Weiß'], black: ['Black', 'Schwarz'], check: ['Check', 'Schach'], random: ['Random', 'Zufall'],
  play: ['Play', 'Spielen'], train: ['Train', 'Trainieren'], computer: ['Against the computer', 'Gegen den Computer'], friend: ['Two players', 'Zu zweit'],
  friendSub: ['One device, face to face', 'Ein Gerät, einander gegenüber'], level: ['Level', 'Stufe'], youPlay: ['You play', 'Du spielst'], clock: ['Clock', 'Uhr'], noClock: ['None', 'Keine'],
  coach: ['Coach', 'Trainer'], coachSub: ['Warns you before a mistake counts', 'Warnt dich, bevor ein Fehler zählt'],
  start: ['Start game', 'Partie starten'], resume: ['Continue game', 'Partie fortsetzen'], move: ['Move', 'Zug'],
  faceMode: ['Face to face', 'Gegenüber'], faceSub: ['Black’s pieces turn towards the other side', 'Schwarze Figuren zeigen zur anderen Seite'],
  puzzles: ['Puzzles', 'Aufgaben'], endgames: ['Endgames', 'Endspiele'], openings: ['Openings', 'Eröffnungen'], coordsT: ['Coordinates', 'Koordinaten'],
  puzzlesSub: ['Rating', 'Wertung'], coordsSub: ['Best', 'Bestwert'], settings: ['Settings', 'Einstellungen'], back: ['Back', 'Zurück'],
  undo: ['Take back', 'Zurücknehmen'], hint: ['Hint', 'Tipp'], flip: ['Turn board', 'Brett drehen'], more: ['Game menu', 'Partiemenü'], resign: ['Resign', 'Aufgeben'], draw: ['Agree to a draw', 'Remis vereinbaren'],
  newGame: ['New game', 'Neue Partie'], review: ['Review game', 'Partie prüfen'], sharePgn: ['Share PGN', 'PGN teilen'], copied: ['PGN copied', 'PGN kopiert'], close: ['Close', 'Schließen'],
  yourTurn: ['Your move', 'Du bist am Zug'], thinking: ['Thinking', 'Denkt nach'], toMove: ['to move', 'am Zug'], you: ['You', 'Du'],
  wins: ['wins', 'gewinnt'], drawn: ['Draw', 'Remis'], youWin: ['You win', 'Du gewinnst'], youLose: ['You lose', 'Du verlierst'],
  checkmate: ['Checkmate', 'Schachmatt'], stalemate: ['Stalemate', 'Patt'], material: ['Not enough material to mate', 'Zu wenig Material zum Matt'], fifty: ['Fifty moves without progress', '50 Züge ohne Fortschritt'],
  repetition: ['Same position three times', 'Dreimal dieselbe Stellung'], time: ['Time ran out', 'Zeit abgelaufen'], resigned: ['Resignation', 'Aufgabe'], agreement: ['By agreement', 'Durch Vereinbarung'],
  coachWarn: ['Careful. The reply {m} hurts: your winning chances fall from {a} % to {b} %.', 'Vorsicht. Die Antwort {m} tut weh: deine Gewinnchance fällt von {a} % auf {b} %.'],
  playOn: ['Play it anyway', 'Trotzdem spielen'], hintPiece: ['Look at the marked piece. Tap again for the move.', 'Schau auf die markierte Figur. Noch einmal tippen zeigt den Zug.'],
  coachOk: ['The coach is watching. You will hear from it only when a move goes wrong.', 'Der Trainer schaut zu. Er meldet sich nur, wenn ein Zug danebengeht.'],
  firstMove: ['Moves appear here.', 'Hier stehen die Züge.'],
  allThemes: ['All themes', 'Alle Motive'], next: ['Next puzzle', 'Nächste Aufgabe'], retry: ['Try again', 'Nochmal'], solution: ['Show solution', 'Lösung zeigen'],
  findMove: ['Find the best move for {c}.', 'Finde den besten Zug für {c}.'], rightGo: ['Right. Keep going.', 'Richtig. Weiter.'], solved: ['Solved.', 'Gelöst.'], solvedLate: ['Solved, but not on the first try.', 'Gelöst, aber nicht im ersten Anlauf.'],
  wrong: ['That is not it. Look again.', 'Das ist es nicht. Schau noch einmal.'], streak: ['Streak', 'Serie'], puzzleNo: ['Puzzle rated', 'Aufgabe mit Wertung'], noneLeft: ['You have solved every puzzle with this theme. Starting over.', 'Du hast alle Aufgaben zu diesem Motiv gelöst. Es geht von vorn los.'],
  goalWin: ['Goal: win', 'Ziel: gewinnen'], goalDraw: ['Goal: hold the draw', 'Ziel: Remis halten'], done: ['Done', 'Geschafft'], missed: ['Goal missed', 'Ziel verfehlt'], reached: ['Goal reached', 'Ziel erreicht'], again: ['Start over', 'Von vorn'], nextOne: ['Next', 'Weiter'],
  openingGo: ['Your move: {n} of {m}', 'Dein Zug: {n} von {m}'], openingHint: ['The line goes on with {m}.', 'Die Variante geht mit {m} weiter.'], openingWrong: ['Playable or not, this line goes on differently.', 'Spielbar oder nicht: Diese Variante geht anders weiter.'], openingDone: ['Line complete with {n} slips.', 'Variante komplett, {n} Fehler.'], openingClean: ['Line complete without a slip.', 'Variante komplett, ohne Fehler.'], playFrom: ['Play on from here', 'Von hier weiterspielen'], clean: ['Clean runs', 'Fehlerfrei'],
  find: ['Tap', 'Tippe auf'], coordsGo: ['Tap the named square. You have 30 seconds.', 'Tippe auf das genannte Feld. Du hast 30 Sekunden.'], startT: ['Start', 'Start'], score: ['Score', 'Punkte'], coordsEnd: ['{n} squares in 30 seconds.', '{n} Felder in 30 Sekunden.'],
  analysing: ['Checking move {n} of {m}', 'Prüfe Zug {n} von {m}'], accuracy: ['Accuracy', 'Genauigkeit'], blunder: ['Blunder', 'Patzer'], mistake: ['Mistake', 'Fehler'], inaccuracy: ['Inaccuracy', 'Ungenauigkeit'], goodMove: ['Good move', 'Guter Zug'], bestMove: ['Best move', 'Bester Zug'], better: ['Better: {m}', 'Besser: {m}'], startPos: ['Starting position', 'Ausgangsstellung'],
  noReview: ['Finish a game first, then come back here.', 'Spiel zuerst eine Partie zu Ende, dann komm wieder.'], lastGame: ['Your last game', 'Deine letzte Partie'], reviewSub: ['Find the turning points', 'Wendepunkte finden'],
  language: ['Language', 'Sprache'], look: ['Appearance', 'Darstellung'], auto: ['Auto', 'Auto'], light: ['Light', 'Hell'], dark: ['Dark', 'Dunkel'], sound: ['Sound', 'Ton'], haptics: ['Vibration', 'Vibration'], coordsS: ['Coordinates on the board', 'Koordinaten am Brett'], dots: ['Show legal moves', 'Mögliche Züge zeigen'], version: ['Version', 'Version'],
  credits: ['Free software under the GPL 3.0, without any warranty. Engine: Stockfish 19 from level 6 and for all analysis (GPL 3.0, stockfishchess.org); browser build by Nathan Rugg. Puzzles: Lichess database (CC0). Typeface: Archivo (OFL).', 'Freie Software unter der GPL 3.0, ohne jede Gewähr. Engine: Stockfish 19 ab Stufe 6 und für jede Analyse (GPL 3.0, stockfishchess.org); Browserfassung von Nathan Rugg. Aufgaben: Lichess-Datenbank (CC0). Schrift: Archivo (OFL).'], 
} satisfies Record<string, [string, string]>;
export type Key = keyof typeof T;

export const li = () => (getSettings().lang === 'de' ? 1 : 0);
export const t = (k: Key, v?: Record<string, string | number>) => {
  let s: string = T[k][li()];
  if (v) for (const [a, b] of Object.entries(v)) s = s.replace(`{${a}}`, String(b));
  return s;
};
export const LEVEL_NAMES: [string, string][] = [
  ['First steps', 'Erste Schritte'], ['Beginner', 'Anfänger'], ['Learner', 'Lehrling'], ['Casual', 'Hobby'], ['Coffee house', 'Kaffeehaus'],
  ['Regular', 'Stammgast'], ['Club', 'Verein'], ['Strong club', 'Starker Verein'], ['Expert', 'Experte'], ['Full strength', 'Volle Stärke'],
];
export const THEME_NAMES: Record<string, [string, string]> = {
  mateIn1: ['Mate in 1', 'Matt in 1'], mateIn2: ['Mate in 2', 'Matt in 2'], mateIn3: ['Mate in 3', 'Matt in 3'], fork: ['Fork', 'Gabel'], pin: ['Pin', 'Fesselung'], skewer: ['Skewer', 'Spieß'],
  discoveredAttack: ['Discovered attack', 'Abzug'], hangingPiece: ['Hanging piece', 'Hängende Figur'], deflection: ['Deflection', 'Ablenkung'], sacrifice: ['Sacrifice', 'Opfer'], backRankMate: ['Back-rank mate', 'Grundreihenmatt'], promotion: ['Promotion', 'Umwandlung'], endgame: ['Endgame', 'Endspiel'],
};
/** SAN with the piece letters of the current language. */
export const loc = (san: string) => (li() ? san.replace(/[NBRQK]/g, (c) => ({ N: 'S', B: 'L', R: 'T', Q: 'D', K: 'K' })[c]!) : san);
